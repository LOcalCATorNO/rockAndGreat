// The source accepts standard GLBs. GitHub's text transport packs the same bytes
// as gzip/base64; decode locally before giving the ordinary GLB to GLTFLoader.
export async function loadModel(loader,url){
  const absolute=new URL(url,location.href);
  const modelBase=new URL('.',absolute).href;
  if(import.meta.env.DEV){
    const direct=await fetch(absolute);
    if(direct.ok){
      const sample=await direct.arrayBuffer();
      if(sample.byteLength>=12&&new DataView(sample).getUint32(0,true)===0x46546c67){
        return loader.parseAsync(sample,modelBase);
      }
    }
  }
  const packed=await fetch(new URL(absolute.href+'.txt'));
  if(!packed.ok)throw new Error('Модель не найдена: '+absolute.pathname);
  const data=await packed.text();
  const encoded=Uint8Array.from(atob(data.trim()),c=>c.charCodeAt(0));
  const stream=new Blob([encoded]).stream().pipeThrough(new DecompressionStream('gzip'));
  const model=await new Response(stream).arrayBuffer();
  return loader.parseAsync(model,modelBase);
}
