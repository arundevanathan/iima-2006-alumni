import test from 'node:test';
import assert from 'node:assert/strict';
import {readOrientation,orientationTiff,jpegOrientation,pngOrientation} from '../image-orientation.mjs';
test('all eight EXIF orientations survive minimal privacy-safe reconstruction',()=>{
 for(let o=1;o<=8;o++){
  const t=orientationTiff(o);
  assert.equal(t.length,26);
  assert.equal(readOrientation(t),o);
  const j=jpegOrientation(o);
  assert.equal(j.length,36);
  assert.equal(readOrientation(j.subarray(10)),o);
  const p=pngOrientation(o);
  assert.equal(readOrientation(p.subarray(8,-4)),o);
 }
});
test('big endian and malformed EXIF',()=>{
 assert.equal(readOrientation(Uint8Array.of(77,77,0,42,0,0,0,8,0,1,1,18,0,3,0,0,0,1,0,6,0,0,0,0,0,0)),6);
 for(let n=0;n<22;n++)assert.equal(readOrientation(orientationTiff(6).slice(0,n)),1);
 assert.equal(readOrientation(orientationTiff(99)),1);
});
import {cleanPhoto} from '../image-orientation.mjs';
test('JPEG sanitizer keeps orientation but removes unrelated EXIF and comment bytes',()=>{
 const scan=Uint8Array.of(255,218,0,2,11,22,255,217);
 for(let o=1;o<=8;o++){
  const jpg=Uint8Array.of(255,216,...jpegOrientation(o),255,254,0,5,1,2,3,...scan);
  const clean=cleanPhoto(jpg);
  assert.equal(clean.type,'image/jpeg');
  assert.deepEqual(clean.bytes,Uint8Array.of(255,216,...(o===1?[]:jpegOrientation(o)),...scan));
 }
});
test('cleanPhoto turns a photo clockwise by changing only its orientation tag',()=>{
 const scan=Uint8Array.of(255,218,0,2,11,22,255,217);
 const jpg=o=>Uint8Array.of(255,216,...(o===1?[]:jpegOrientation(o)),...scan);
 // Each cycle is one display orientation turned 90 degrees clockwise at a time; the second one is the mirrored photos.
 for(const cycle of [[1,6,3,8],[2,7,4,5]])for(let i=0;i<4;i++)for(const [step,angle] of [90,180,270].entries())
  assert.deepEqual(cleanPhoto(jpg(cycle[i]),angle).bytes,jpg(cycle[(i+step+1)%4]),`${cycle[i]} turned ${angle}`);
 const chunk=(type,...data)=>[0,0,0,data.length,...Buffer.from(type),...data,0,0,0,0];
 const png=o=>Uint8Array.of(137,80,78,71,13,10,26,10,...chunk('IHDR',1),...(o===1?[]:pngOrientation(o)),...chunk('IDAT',2),...chunk('IEND'));
 assert.deepEqual(cleanPhoto(png(1),90),{bytes:png(6),type:'image/png'});
 assert.deepEqual(cleanPhoto(png(6),270).bytes,png(1));
});
test('a JPEG with extra data after the picture is accepted, and the extra data is dropped',()=>{
 // Samsung and Google phones add a motion clip or notes after the end of the picture; other phones pad with zeros.
 const picture=[255,216,255,219,0,3,1,255,218,0,2,11,255,0,22,255,208,33,255,196,0,4,255,217,255,218,0,2,44,255,255,217];
 const kept=Uint8Array.from(picture);
 for(const extra of [[],[0,0,0],[...Buffer.from('SEFT')],[255,216,...jpegOrientation(6),255,218,0,2,9,255,217]])
  assert.deepEqual(cleanPhoto(Uint8Array.from([...picture,...extra])),{bytes:kept,type:'image/jpeg'});
 assert.equal(cleanPhoto(kept.subarray(0,-2)),null,'a photo that was cut short is still refused');
});
test('padding between JPEG segments is allowed',()=>{
 assert.deepEqual(cleanPhoto(Uint8Array.of(255,216,255,255,255,219,0,3,1,255,218,0,2,11,255,217)).bytes,Uint8Array.of(255,216,255,219,0,3,1,255,218,0,2,11,255,217));
});
