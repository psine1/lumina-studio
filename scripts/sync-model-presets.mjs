import { createHash } from 'node:crypto';
import { readdir, mkdir, writeFile, copyFile, readFile } from 'node:fs/promises';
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
  for (const role of ['face', 'body']) await copyFile(path.join(source, 'TURNAROUNDS', `${id}_${role}_turnaround.png`), path.join(output, `original-${role}.png`));
  const faceSource = path.join(source, 'TURNAROUNDS', `${id}_face_turnaround.png`);
  const { width, height } = await sharp(faceSource).metadata();
  // Crop only: no resize, JPEG conversion or loss of source pixel detail.
  await sharp(faceSource).extract({left:0,top:0,width:Math.floor(width/4),height}).png().toFile(path.join(output,'face-detail.png'));
  const training = [];
  for (const role of ['face', 'body']) {
    const input = path.join(source, 'TURNAROUNDS', `${id}_${role}_turnaround.png`);
    const info = await sharp(input).metadata();
    for (let panel = 0; panel < 4; panel++) {
      const left = Math.floor(panel * info.width / 4), right = Math.floor((panel + 1) * info.width / 4);
      const filename = `training-${role}-${panel}.png`;
      await sharp(input).extract({left,top:0,width:right-left,height:info.height}).png().toFile(path.join(output,filename));
      training.push({ path:`/model-presets/${id}/${filename}`, sha256:createHash('sha256').update(await readFile(path.join(output,filename))).digest('hex') });
    }
  }
  const hashes = {};
  for (const [key, filename] of Object.entries({ face:'original-face.png', body:'original-body.png', faceDetail:'face-detail.png' })) hashes[key] = createHash('sha256').update(await readFile(path.join(output,filename))).digest('hex');
  await sharp(path.join(source, 'FOTOS', `${id}_face_closeup.png`)).resize(400,480).webp({quality:82}).toFile(path.join(output,'portrait.webp'));
  presets.push({id,name:id.replace(/^[^_]+_/, '').replaceAll('_',' '),gender,training,assetHashes:hashes,faceDetail:`/model-presets/${id}/face-detail.png`,portrait:`/model-presets/${id}/portrait.webp`,face:`/model-presets/${id}/original-face.png`,body:`/model-presets/${id}/original-body.png`});
 }
}
await writeFile(path.join(root,'lib/social/model-catalog.json'),JSON.stringify(presets,null,2)+'\n');
console.log(`Prepared ${presets.length} presets from TURNAROUNDS.`);
