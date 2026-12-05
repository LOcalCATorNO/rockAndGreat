import {readdir,readFile,writeFile,rm} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {join} from 'node:path';

const dir=process.argv[2]||'dist/assets/models';
const keep=new Set((process.argv[3]||'').split(',').filter(Boolean));
for(const file of await readdir(dir)){
  if(!file.endsWith('.glb'))continue;
  const path=join(dir,file);
  if(!keep.size||keep.has(file.replace(/\.glb$/,''))){
    const bytes=await readFile(path);
    await writeFile(path+'.txt',gzipSync(bytes,{level:9}).toString('base64'));
  }
  await rm(path);
}
