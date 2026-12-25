import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
export function mobileCode(version) {
  const match=/^(\d+)\.(\d+)\.(\d+)(?:-nightly\.([1-9]\d*))?$/.exec(version);
  assert.ok(match,'Expected Stable or Nightly');
  const [,major,minor,patch,n]=match.map(Number);
  assert.ok(major<=20 && minor<=999 && patch<=99 && !(n>=999),'Mobile version range exhausted');
  return major*100000000+minor*100000+patch*1000+(Number.isNaN(n)?999:n);
}
export const code=mobileCode(JSON.parse(readFileSync('package.json')).version);
if(process.argv.includes('--print-code')) console.log(code);
