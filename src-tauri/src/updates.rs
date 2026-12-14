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

fn compatible(current: &Version, next: &Version) -> bool {
    let track = |v: &Version| match v.pre.as_str().split('.').next() {
        Some("") => 3, Some("beta") => 2, Some("alpha") => 1, _ => 0,
    };
    track(current)>0 && track(next)>=track(current) && next.build.is_empty()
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

async fn small(client: &reqwest::Client, url: &str) -> Result<Vec<u8>> {
    let mut response = client.get(url).send().await.map_err(|_| "Update service unreachable.")?
        .error_for_status().map_err(|_| "Signed release files unavailable.")?;
    let mut data = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|_| INVALID)? {
        if data.len()+chunk.len()>65536 {return Err(INVALID)}
        data.extend_from_slice(&chunk);
    }
    Ok(data)
}

#[tauri::command]
pub async fn check_update(app: AppHandle, pending: State<'_, Pending>, version: String) -> Result<()> {
    let mut slot = pending.0.try_lock().map_err(|_| BUSY)?;
    *slot = None;
    let next = Version::parse(&version).map_err(|_| INVALID)?;
    if !cfg!(all(target_os="windows",target_arch="x86_64",not(debug_assertions)))
        || !compatible(&app.package_info().version, &next) { return Err(INVALID) }
    let root = format!("{BASE}/v{next}");
    let endpoint = format!("{root}/latest.json");
    let client = reqwest::Client::builder().https_only(true).timeout(Duration::from_secs(12))
        .build().map_err(|_| INVALID)?;
    let raw = small(&client,&endpoint).await?;
    let sig = small(&client,&format!("{endpoint}.sig")).await?;
    let key = app.config().plugins.0["updater"]["pubkey"].as_str().ok_or(INVALID)?;
    let manifest = verified_json(&raw,std::str::from_utf8(&sig).map_err(|_| INVALID)?,key)?;
    let asset = format!("{root}/CAC-{next}-windows-x64-setup.exe");
    let target = &manifest["platforms"]["windows-x86_64"];
    if manifest["version"] != version || target["url"] != asset {return Err(INVALID)}
    Signature::decode(&decode(target["signature"].as_str().ok_or(INVALID)?)?).map_err(|_|INVALID)?;
    // Require the plugin's own parsed response to equal the signed document.
    let update = app.updater_builder().endpoints(vec![endpoint.parse().map_err(|_| INVALID)?])
        .map_err(|_| INVALID)?.timeout(Duration::from_secs(90)).build().map_err(|_| INVALID)?
        .check().await.map_err(|_| INVALID)?.ok_or(INVALID)?;
    if update.raw_json != manifest || update.version != version || update.download_url.as_str()!=asset
        || target["signature"] != update.signature {return Err(INVALID)}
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
    fn channel_and_downgrade_guard() {
        let v=|s| Version::parse(s).unwrap();
        let current=v("0.1.0-alpha.2");
        for s in ["0.1.0-alpha.1","0.1.0-alpha.2","1.0.0-canary.1","0.1.0+other"] {
            assert!(!compatible(&current,&v(s)));
        }
        for s in ["0.1.0-alpha.10","0.1.0-beta.1","0.1.0"] {assert!(compatible(&current,&v(s)));}
        assert!(!compatible(&v("0.1.0"),&v("1.0.0-alpha.1")));
    }
}
