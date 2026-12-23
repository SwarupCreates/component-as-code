import {readFileSync,writeFileSync,cpSync,existsSync} from 'node:fs';
const root='src-tauri/gen/android/';
const [major,minor,patch,n]=JSON.parse(readFileSync('package.json')).version.match(/^(\d+)\.(\d+)\.(\d+)(?:-nightly\.(\d+))?$/).slice(1).map(Number);
if(major>20||minor>999||patch>99||n>=999) throw Error('Android version range exhausted');
const code=major*100000000+minor*100000+patch*1000+(Number.isNaN(n)?999:n);
function update(file,fn){
 const path=root+file;
 writeFileSync(path,fn(readFileSync(path,'utf8')));
}
for(const prefix of ['','buildSrc/']) update(prefix+'build.gradle.kts',s=>s.replace('gradle:9.5.2','gradle:8.11.1'));
update('gradle/wrapper/gradle-wrapper.properties',s=>s.replace('gradle-9.9.2','gradle-8.14.3').split('\nnetworkTimeout=')[0]+'\nnetworkTimeout=120000\ndistributionSha256Sum=bd71102213493060956ec229d946beee57158dbd89d0e62b91bca0fa2c5f3531\n');
update('gradle.properties',s=>s.includes('android.useAndroidX=true')?s:s+'\nandroid.useAndroidX=true\n');
update('app/build.gradle.kts',s=>s.replaceAll('Sdk = 37','Sdk = 36').replace(/optimization\s*\{\s*enable = true\s*\}/,'isMinifyEnabled = false').replace('isMinifyEnabled = true','isMinifyEnabled = false').replace(/versionCode = .*/, 'versionCode = '+code));
const main=root+'app/src/main/';
cpSync('mobile-output/icons/android',main+'res',{recursive:true});
if(existsSync('mobile/android/MainActivity.kt'))cpSync('mobile/android/MainActivity.kt',main+'java/com/swarupcreates/componentascode/MainActivity.kt');
