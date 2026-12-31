// Each packet contains 1–128 RGBA texels. Bit 7 selects a repeated texel
// instead of a literal span. The file always uses the original byte order.
export function packPlane(bytes) {
  const words = new Uint32Array(bytes.buffer,bytes.byteOffset,bytes.length/4);
  const packed = new Uint8Array(bytes.length);
  let i=0,offset=0;
  while (i<words.length) {
    const start=i++;
    const limit=Math.min(start+128,words.length);
    const repeat=words[start]===words[i];
    if (repeat) {
      while(i<limit && words[i]===words[start]) i++;
    } else {
      while(i<limit && words[i]!==words[i+1]) i++;
    }
    const len=i-start;
    const size=repeat?4:4*len;
    if (offset+1+size>=bytes.length) return bytes;
    packed[offset++]=(repeat?128:0)|(len-1);
    packed.set(bytes.subarray(4*start,4*start+size),offset);
    offset+=size;
  }
  return packed.subarray(0,offset);
}

export function unpackPlane(bytes,length) {
  if (bytes.length===length) return bytes;
  if (bytes.length>length || bytes.length < Math.ceil(length/512)*5) throw Error("Invalid world plane size");
  const result=new Uint8Array(length);
  const words=new Uint32Array(result.buffer);
  let i=0,offset=0;
  while(i<bytes.length) {
    const tag=bytes[i++];
    const count=(tag&127)+1;
    const repeat=(tag&128)!==0;
    const size=repeat?4:count*4;
    if (i+size>bytes.length || offset+count>words.length) throw Error("Invalid cell run");
    if (repeat) {
      // Copy the first pixel byte-for-byte and repeat the native word.
      const pos=offset*4;
      result[pos]=bytes[i];
      result[pos+1]=bytes[i+1];
      result[pos+2]=bytes[i+2];
      result[pos+3]=bytes[i+3];
      words.fill(words[offset],offset+1,offset+count);
    } else {
      result.set(bytes.subarray(i,i+size),offset*4);
    }
    offset+=count;
    i+=size;
  }
  if (offset!==words.length) throw Error("Truncated world plane");
  return result;
}
