import { readdir, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
const root = path.resolve(import.meta.dirname, '..');
const presets = [];
for (const gender of ['mujeres', 'hombres']) {
 for (const person of await readdir(path.join(root, 'modelos', gender), {withFileTypes:true})) {
  if (!person.isDirectory()) continue;
  const id = person.name;
  const source = path.join(root, 'modelos', gender, id);
  const output = path.join(root, 'public/model-presets', id);
  await mkdir(output, {recursive:true});
  // Never substitute FOTOS for identity references from TURNAROUNDS.
  for (const role of ['face', 'body']) await sharp(path.join(source, 'TURNAROUNDS', `${id}_${role}_turnaround.png`)).resize({width:1600,height:1600,fit:'inside',withoutEnlargement:true}).jpeg({quality:88}).toFile(path.join(output, `${role}.jpg`));
  const faceSource = path.join(source, 'TURNAROUNDS', `${id}_face_turnaround.png`);
  const { width, height } = await sharp(faceSource).metadata();
  // The frontal view is the first panel of these four-view turnaround sheets.
  await sharp(faceSource).extract({left:0,top:0,width:Math.floor(width/4),height}).resize({width:900,height:1200,fit:'inside',withoutEnlargement:true}).jpeg({quality:94}).toFile(path.join(output,'face-detail.jpg'));
  await sharp(path.join(source, 'FOTOS', `${id}_face_closeup.png`)).resize(400,480).webp({quality:82}).toFile(path.join(output,'portrait.webp'));
  presets.push({id,name:id.replace(/^[^_]+_/, '').replaceAll('_',' '),gender,faceDetail:`/model-presets/${id}/face-detail.jpg`,portrait:`/model-presets/${id}/portrait.webp`,face:`/model-presets/${id}/face.jpg`,body:`/model-presets/${id}/body.jpg`});
 }
}
await writeFile(path.join(root,'lib/social/model-catalog.json'),JSON.stringify(presets,null,2)+'\n');
console.log(`Prepared ${presets.length} presets from TURNAROUNDS.`);
