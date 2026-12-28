import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './fixture.mjs';
import {photoScript} from '../photo-client.mjs';
import {socialScript} from '../social.mjs';

const client=new Function(photoScript+';return {photoKind,uploadablePhoto,offerAllPhotos};')();
const file=(name,...bytes)=>new File([Uint8Array.from(bytes)],name);
const ftyp=brand=>[0,0,0,24,...Buffer.from('ftyp'+brand)];

test('the format is read from the contents first and the extension second',async()=>{
 for(const [expected,sample] of [
  ['jpeg',file('a.heic',255,216,255)],['png',file('a',137,80,78,71,13,10,26,10)],
  ['heic',file('IMG_1.jpg',...ftyp('heic'))],['heic',file('a',...ftyp('mif1'))],['avif',file('a.png',...ftyp('avif'))],
  ['video',file('a.jpg',...ftyp('qt  '))],['gif',file('a',...Buffer.from('GIF89a'))],
  ['webp',file('a.jpg',...Buffer.from('RIFF1234WEBP'))],['tiff',file('a',73,73,42,0)],['bmp',file('a',...Buffer.from('BM12'))],
  ['heic',file('a.HEIF',1,2)],['tiff',file('scan.tif',1,2)],['xyz',file('a.xyz',1,2)],['',file('noname',1,2)]
 ])assert.equal(await client.photoKind(sample),expected,sample.name);
});
test('JPEG and PNG files are sent untouched, and other files say what went wrong',async()=>{
 const jpg=file('a.jpg',255,216,255);
 assert.deepEqual(await client.uploadablePhoto(jpg),{file:jpg});
 await assert.rejects(client.uploadablePhoto(file('clip.jpg',...ftyp('qt  '))),/clip\.jpg is a video/);
 await assert.rejects(client.uploadablePhoto(file('a.xyz',1,2)),/a\.xyz \(XYZ\) could not be converted/);
 const big=file('big.jpg',255,216,255);Object.defineProperty(big,'size',{value:16*1024*1024});
 await assert.rejects(client.uploadablePhoto(big),/big\.jpg is over 15 MB/);
});
test('the decoder is served whole, and only it may run WebAssembly',async()=>{
 const {call}=fixture();
 const response=await call('/photo-decoder.js?v=1'),script=await response.text();
 assert.equal(response.status,200);
 assert.match(response.headers.get('Content-Security-Policy'),/'wasm-unsafe-eval'/);
 assert.doesNotMatch((await call('/social.js')).headers.get('Content-Security-Policy')||'',/wasm/);
 new Function(script);
 assert.match(script,/self\.onmessage=/);
 new Function(socialScript);
});
