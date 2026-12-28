// Runs in a browser worker: takes {kind,bytes} and answers {width,height,pixels} (RGBA) or {error}.
async function readHeic(bytes) {
  const heif=await libheif({}), images=new heif.HeifDecoder().decode(bytes);
  if (!images.length) throw new Error('No picture found');
  const image=images.find(i=>i.is_primary?.())||images[0], width=image.get_width(), height=image.get_height();
  const pixels=await new Promise((resolve,reject)=>image.display({data:new Uint8ClampedArray(width*height*4),width,height},
    out=>out?resolve(out.data):reject(new Error('Could not decode'))));
  return {width,height,pixels};
}
function readTiff(bytes) {
  // A TIFF can hold several pictures, such as a thumbnail; the widest is the photo.
  const page=UTIF.decode(bytes.buffer).filter(p=>p.t256&&p.t257).sort((a,b)=>b.t256[0]-a.t256[0])[0];
  if (!page) throw new Error('No picture found');
  UTIF.decodeImage(bytes.buffer,page);
  return {width:page.width,height:page.height,pixels:new Uint8ClampedArray(UTIF.toRGBA8(page)),orientation:page.t274?.[0]||1};
}
self.onmessage=async({data:{kind,bytes}})=>{
  try {
    const picture=await (kind==='tiff'?readTiff:readHeic)(bytes);
    self.postMessage(picture,[picture.pixels.buffer]);
  } catch (error) { self.postMessage({error:String(error?.message||error)}); }
};
