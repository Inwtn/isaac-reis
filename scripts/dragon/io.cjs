// node io.cjs read in.jpg out.raw        -> writes raw rgb(a) + prints w h c
// node io.cjs write in.raw w h c out.(jpg|png|webp) [quality]
const sharp=require('sharp');const fs=require('fs');const a=process.argv.slice(2);sharp.cache(false);
(async()=>{if(a[0]==='read'){const {data,info}=await sharp(a[1]).raw().toBuffer({resolveWithObject:true});fs.writeFileSync(a[2],data);console.log(info.width,info.height,info.channels);}
else{const [,i,w,h,c,o,q]=a;let s=sharp(fs.readFileSync(i),{raw:{width:+w,height:+h,channels:+c},limitInputPixels:false});
s=/webp$/.test(o)?s.webp({quality:+(q||82),alphaQuality:90,effort:6,smartSubsample:true}):/png$/.test(o)?s.png():s.jpeg({quality:+(q||90),chromaSubsampling:'4:4:4'});await s.toFile(o);}})();
