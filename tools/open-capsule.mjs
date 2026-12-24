// Offline only. No dependencies other than Node 24+. Never import from the Worker.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';

export async function readLetter(bytes,privateKey){
  const header=bytes.subarray(0,408);
  if(header.length!==408||header.toString('ascii',0,8)!=='IIMA06v1')throw Error('Unexpected archive format');
  const rsa=await crypto.subtle.importKey('pkcs8',privateKey.export({type:'pkcs8',format:'der'}),
    {name:'RSA-OAEP',hash:'SHA-256'},false,['unwrapKey']);
  const aes=await crypto.subtle.unwrapKey('raw',header.subarray(24),rsa,'RSA-OAEP',{name:'AES-GCM',length:256},false,['decrypt']);
  const plain=Buffer.from(await crypto.subtle.decrypt({name:'AES-GCM',iv:header.subarray(12,24),additionalData:header},aes,bytes.subarray(408)));
  const end=plain.indexOf(10);
  if(end<0)throw Error('Missing metadata');
  const note=JSON.parse(plain.toString('utf8',0,end)),file=plain.subarray(end+1);
  if(note.member!==header.readUInt32BE(8)||file.length!==(note.attachment?.size||0)||!Array.isArray(note.answers))
    throw Error('Invalid member or attachment');
  return {note,file};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  if(Date.now()<Date.parse('2031-01-01T00:00:00+05:30'))throw Error('Keep sealed until the 2031 reunion');
  const [, ,keeper,archive,out]=process.argv;
  if(!out)throw Error('Usage: node open-capsule.mjs keeper.pem 123.capsule new-private-directory');
  const {createPrivateKey}=await import('node:crypto');
  const {note,file}=await readLetter(readFileSync(archive),createPrivateKey(readFileSync(keeper)));
  mkdirSync(out,{mode:0o700});
  const save=(name,data)=>writeFileSync(join(out,name),data,{flag:'wx',mode:0o600});
  save('letter.txt',['Dear 2031…',note.name,'Roster ID '+note.member,note.created,
    ...note.answers.filter(a=>a.text).map(a=>a.prompt+'\n'+a.text)].join('\n\n'));
  if(file.length){
    const ext=new Map(Object.entries({'image/jpeg':'jpg','image/png':'png','image/heic':'heic','image/heif':'heif',
      'image/gif':'gif','image/webp':'webp','video/mp4':'mp4','video/quicktime':'mov','video/webm':'webm','video/x-m4v':'m4v'}));
    save('attachment.'+(ext.get(note.attachment.type)||'bin'),file);
  }
}
