use base64::{engine::general_purpose::STANDARD, Engine};
use minisign_verify::{PublicKey, Signature};
use semver::Version;
use serde_json::Value;
use std::time::Duration;
use tauri::{async_runtime::Mutex, ipc::Channel, AppHandle, State};
use tauri_plugin_updater::{Update, UpdaterExt};

const BASE: &str = "https://github.com/SwarupCreates/component-as-code/releases/download";
const INVALID: &str = "Update metadata could not be verified.";
const BUSY: &str = "An update is already in progress.";
type Result<T> = std::result::Result<T, &'static str>;

#[derive(Default)]
pub struct Pending(Mutex<Option<(Update, Option<Vec<u8>>)>>);

fn nightly(v: &Version) -> bool {
    v.pre.as_str().strip_prefix("nightly.").is_some_and(|n|
        !n.is_empty() && n != "0" && n.bytes().all(|b| b.is_ascii_digit()))
}

fn compatible(current: &Version, next: &Version, opt_in: bool) -> bool {
    let track = |v: &Version| match v.pre.as_str().split('.').next() {
        Some("") => 4, Some("rc") => 3, Some("beta") => 2, Some("alpha") => 1, _ => 0,
    };
    let eligible = next.pre.is_empty() || (opt_in && nightly(next))
        || (track(current)>0 && track(next)>=track(current));
    (nightly(current) || track(current)>0) && eligible && next.build.is_empty()
        && next.cmp_precedence(current).is_gt()
}

fn decode(s: &str) -> Result<String> {
    String::from_utf8(STANDARD.decode(s.trim()).map_err(|_| INVALID)?).map_err(|_| INVALID)
}

fn verified_json(data: &[u8], sig: &str, key: &str) -> Result<Value> {
    let public = PublicKey::decode(&decode(key)?).map_err(|_| INVALID)?;
    let signature = Signature::decode(&decode(sig)?).map_err(|_| INVALID)?;
    public.verify(data, &signature, true).map_err(|_| INVALID)?;
    serde_json::from_slice(data).map_err(|_| INVALID)
}

const NETWORK: &str = "Update service unreachable. Check your connection and retry.";
const TIMEOUT: &str = "Update check timed out. Try again.";
const UNAVAILABLE: &str = "Signed release files unavailable.";
const CONNECT: Duration = Duration::from_secs(8);

fn metadata_budget() -> Duration {
    let seconds = std::env::var("CAC_UPDATE_METADATA_TIMEOUT_SECS")
        .ok().and_then(|v| v.parse::<u64>().ok()).unwrap_or(45);
    Duration::from_secs(seconds.clamp(10, 120))
}

// Hyper divides this budget among resolved addresses. Avoid waiting for the
// Windows TCP timeout on one unresponsive CDN address. Never pin CDN IPs.
fn transport(builder: reqwest::ClientBuilder) -> reqwest::ClientBuilder {
    builder.https_only(true).connect_timeout(CONNECT)
}

enum FetchError {
    Transient,
    Stop(&'static str),
}

fn network_error(error: reqwest::Error) -> FetchError {
    if error.is_timeout() || error.is_connect() || error.is_body() {
        FetchError::Transient
    } else {
        FetchError::Stop(NETWORK)
    }
}

async fn fetch_once(client: &reqwest::Client, url: &str) -> std::result::Result<Vec<u8>, FetchError> {
    let mut response = client.get(url).send().await.map_err(network_error)?;
    match response.status().as_u16() {
        200 => (),
        408 | 500 | 502 | 503 | 504 if !response.headers().contains_key(reqwest::header::RETRY_AFTER) =>
            return Err(FetchError::Transient),
        429 => return Err(FetchError::Stop("Release request limit reached. Try again later.")),
        _ => return Err(FetchError::Stop(UNAVAILABLE)),
    }
    let mut data = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(network_error)? {
        if data.len() + chunk.len() > 65536 { return Err(FetchError::Stop(INVALID)); }
        data.extend_from_slice(&chunk);
    }
    Ok(data)
}

async fn retry_metadata<F>(mut attempt: impl FnMut() -> F) -> Result<Vec<u8>>
where F: std::future::Future<Output = std::result::Result<Vec<u8>, FetchError>> {
    for delay in [0, 350, 1050] {
        if delay > 0 { tokio::time::sleep(Duration::from_millis(delay)).await; }
        match attempt().await {
            Ok(bytes) => return Ok(bytes),
            Err(FetchError::Stop(reason)) => return Err(reason),
            Err(FetchError::Transient) => continue,
        }
    }
    Err(NETWORK)
}

async fn discover(app: &AppHandle, version: &str, opt_in: bool) -> Result<Update> {
    let next = Version::parse(version).map_err(|_| INVALID)?;
    if !cfg!(all(target_os="windows",target_arch="x86_64",not(debug_assertions)))
        || !compatible(&app.package_info().version, &next, opt_in) { return Err(INVALID) }
    let root = format!("{BASE}/v{next}");
    let endpoint = format!("{root}/latest.json");
    let client = transport(reqwest::Client::builder()).timeout(Duration::from_secs(15))
        .build().map_err(|_| INVALID)?;
    let raw = retry_metadata(|| fetch_once(&client, &endpoint)).await?;
    let signature_url = format!("{endpoint}.sig");
    let sig = retry_metadata(|| fetch_once(&client, &signature_url)).await?;
    let key = app.config().plugins.0["updater"]["pubkey"].as_str().ok_or(INVALID)?;
    let manifest = verified_json(&raw,std::str::from_utf8(&sig).map_err(|_| INVALID)?,key)?;
    let asset = format!("{root}/CAC-{next}-windows-x64-setup.exe");
    let target = &manifest["platforms"]["windows-x86_64"];
    if manifest["version"] != version || target["url"] != asset {return Err(INVALID)}
    Signature::decode(&decode(target["signature"].as_str().ok_or(INVALID)?)?).map_err(|_|INVALID)?;
    // Only pass the authenticated document to Tauri. restore_update performs
    // target/version selection and requires a version-bound package signature.
    let update = app.updater_builder().endpoints(vec![endpoint.parse().map_err(|_| INVALID)?])
        .map_err(|_| INVALID)?.restart_after_install(true).timeout(Duration::from_secs(90))
        .configure_client(transport).build().map_err(|_| INVALID)?
        .restore_update(manifest.clone()).map_err(|_| INVALID)?.ok_or(INVALID)?;
    if update.raw_json != manifest || update.version != version || update.download_url.as_str()!=asset
        || target["signature"] != update.signature {return Err(INVALID)}
    Ok(update)
}

#[tauri::command]
pub async fn check_update(app: AppHandle, pending: State<'_, Pending>, version: String, nightly: bool) -> Result<()> {
    let mut slot = pending.0.try_lock().map_err(|_| BUSY)?;
    if matches!(*slot, Some((_, Some(_)))) { return Err(BUSY); }
    *slot = None;
    let update = tokio::time::timeout(metadata_budget(), discover(&app, &version, nightly))
        .await.map_err(|_| TIMEOUT)??;
    *slot = Some((update,None));
    Ok(())
}

#[tauri::command]
pub async fn download_update(pending: State<'_, Pending>, progress: Channel<(u64,Option<u64>)>) -> Result<()> {
    let mut slot = pending.0.try_lock().map_err(|_| BUSY)?;
    let (update,bytes) = slot.as_mut().ok_or(INVALID)?;
    if bytes.is_some(){return Err(BUSY)}
    let mut received=0;
    *bytes=Some(update.download(|len,total|{
        received+=len as u64;
        let _=progress.send((received,total));
    },||{}).await.map_err(|_| "Download or signature verification failed.")?);
    Ok(())
}

#[tauri::command]
pub async fn install_update(pending: State<'_, Pending>) -> Result<()> {
    let mut slot = pending.0.try_lock().map_err(|_| BUSY)?;
    let (update,bytes)=slot.take().ok_or(INVALID)?;
    update.install(bytes.ok_or(INVALID)?).map_err(|_| "Installer could not start.")
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    #[ignore = "requires local delivery assets signed with the configured release key"]
    fn signed_delivery() {
        verify_delivery(std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../delivery"),env!("CARGO_PKG_VERSION"));
    }

    #[test]
    #[ignore = "requires downloaded public v0.1.0 assets"]
    fn signed_stable_fixture() {
        verify_delivery(std::env::var_os("CAC_STABLE_FIXTURE").unwrap().into(),"0.1.0");
    }

    fn verify_delivery(dir: std::path::PathBuf, version: &str) {
        use std::fs::{read,read_to_string};
        let config:Value=serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        let key=config["plugins"]["updater"]["pubkey"].as_str().unwrap();
        let mut data=read(dir.join("latest.json")).unwrap();
        let sig=read_to_string(dir.join("latest.json.sig")).unwrap();
        let manifest=verified_json(&data,&sig,key).unwrap();
        data[0]^=1;
        assert!(verified_json(&data,&sig,key).is_err());
        assert_eq!(manifest["version"],version);
        let target=&manifest["platforms"]["windows-x86_64"];
        let file=format!("CAC-{version}-windows-x64-setup.exe");
        assert_eq!(target["url"],format!("{BASE}/v{version}/{file}"));
        let signed=read_to_string(dir.join(format!("{file}.sig"))).unwrap();
        assert_eq!(target["signature"],signed.trim());
        let signature=Signature::decode(&decode(&signed).unwrap()).unwrap();
        let public=PublicKey::decode(&decode(key).unwrap()).unwrap();
        let mut bytes=read(dir.join(file)).unwrap();
        public.verify(&bytes,&signature,true).unwrap();
        assert!(signature.trusted_comment().split('\t').any(|f| f==format!("version:{version}")));
        // Parse the real signed release with Tauri against an older package context.
        // No window, network request, installation or production profile.
        let mut context=tauri::generate_context!();
        context.package_info_mut().version=Version::parse("0.1.0-alpha.5").unwrap();
        let app=tauri::Builder::default().any_thread()
            .plugin(tauri_plugin_updater::Builder::new().build()).build(context).unwrap();
        let updater=app.updater_builder().endpoints(vec![BASE.parse().unwrap()]).unwrap().build().unwrap();
        let mut unsupported=manifest.clone();
        let windows=unsupported["platforms"].as_object_mut().unwrap();
        let asset=windows.remove("windows-x86_64").unwrap();
        windows.insert("windows-aarch64".into(),asset);
        assert!(updater.restore_update(unsupported).is_err());
        let update=updater.restore_update(manifest.clone()).unwrap().unwrap();
        update.verify(&bytes).unwrap();
        let mut wrong=manifest.clone();
        wrong["version"]=Value::String("99.0.0".into());
        assert!(updater.restore_update(wrong).unwrap().unwrap().verify(&bytes).is_err());
        bytes[100]^=1;
        assert!(update.verify(&bytes).is_err());
        assert!(public.verify(&bytes,&signature,true).is_err());
    }

    #[test]
    fn transient_retry_limit_and_permanent_failure() {
        tauri::async_runtime::block_on(async {
            let mut tries = 0;
            let failed = retry_metadata(|| {
                tries += 1;
                std::future::ready(Err(FetchError::Transient))
            }).await;
            assert_eq!((failed, tries), (Err(NETWORK), 3));
            let stopped = retry_metadata(|| {
                tries += 1;
                std::future::ready(Err(FetchError::Stop(INVALID)))
            }).await;
            assert_eq!((stopped, tries), (Err(INVALID), 4));
            let recovered = retry_metadata(|| {
                tries += 1;
                std::future::ready(if tries == 5 { Err(FetchError::Transient) } else { Ok(vec![1]) })
            }).await;
            assert_eq!((recovered, tries), (Ok(vec![1]), 6));
        });
    }

    #[test]
    #[ignore = "live GitHub check, downloads and verifies without installing"]
    fn live_alpha4() {
        let mut context = tauri::generate_context!();
        context.package_info_mut().version = Version::parse("0.1.0-alpha.2").unwrap();
        let app = tauri::Builder::default().any_thread()
            .plugin(tauri_plugin_updater::Builder::new().build()).build(context).unwrap();
        tauri::async_runtime::block_on(async {
            let start = std::time::Instant::now();
            let update = tokio::time::timeout(metadata_budget(), discover(app.handle(),"0.1.0-alpha.4",false))
                .await.unwrap().unwrap();
            println!("Authenticated discovery {:?}", start.elapsed());
            let start = std::time::Instant::now();
            let bytes = update.download(|_,_|{},||{}).await.unwrap();
            update.verify(&bytes).unwrap();
            println!("Verified {} bytes in {:?}", bytes.len(), start.elapsed());
        });
    }

    #[test]
    fn channel_and_downgrade_guard() {
        let v=|s| Version::parse(s).unwrap();
        let stable = |a: &Version,b: &Version| compatible(a,b,false);
        let first=v("0.2.0-nightly.2");
        let later=v("0.2.0-nightly.10");
        assert!(!stable(&v("0.1.0"),&later));
        assert!(compatible(&v("0.1.0"),&first,true));
        assert!(compatible(&first,&later,true));
        assert!(!compatible(&later,&first,true));
        assert!(!compatible(&later,&later,true));
        assert!(!stable(&first,&later));
        assert!(stable(&later,&v("0.2.0")));
        assert!(!stable(&later,&v("0.1.1")));
        assert!(stable(&v("0.1.0-alpha.5"),&v("0.1.0")));
        for s in ["0.1.0","0.0.9","0.1.0-alpha.5","0.2.0-canary.1","0.2.0-beta.1","0.2.0-rc.1"] {
            assert!(!stable(&v("0.1.0"),&v(s)));
        }
        let current=v("0.1.0-alpha.2");
        for s in ["0.1.0-alpha.1","0.1.0-alpha.2","1.0.0-canary.1","0.1.0+other"] {
            assert!(!stable(&current,&v(s)));
        }
        for s in ["0.1.0-alpha.10","0.1.0-beta.1","0.1.0-rc.1","0.1.0"] {assert!(stable(&current,&v(s)));}
        assert!(!stable(&v("0.1.0"),&v("1.0.0-alpha.1")));
    }
}
