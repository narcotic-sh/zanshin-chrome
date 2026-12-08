const Ho=["normalization","decode","vad","fbank","embedding","clustering","postprocess"],jo={vadChunkSeconds:10,embeddingWindowSeconds:1.5,embeddingShiftSeconds:.6,maxSpeakers:15,precision:"auto",backend:"auto"};new Set(Ho);function Ut(a){return typeof a=="object"&&a!==null}function Rt(a){return typeof a=="number"&&Number.isFinite(a)}function Yo(a){return Rt(a)&&a>=0}function Vo(a){return Yo(a)&&Number.isSafeInteger(a)}function Ko(a){if(!Ut(a)||a.schemaVersion!==1||a.runtimeAbi!==1||!Ut(a.modelManifest)||!Ut(a.runtimeAssets))return!1;const e=a.modelManifest,t=a.runtimeAssets;return typeof e.url=="string"&&e.url.length>0&&Vo(e.byteLength)&&e.byteLength>0&&typeof e.sha256=="string"&&/^[0-9a-f]{64}$/i.test(e.sha256)&&["audioNormalizerWorker","streamDecoderWorker","ffmpegCoreScript","ffmpegCoreWasm","fbankWasm","clusteringWasm","threadedLayoutWasm","threadedLayoutWorker","exactKnnWorker","nnWasm","nnWorker"].every(r=>typeof t[r]=="string"&&t[r].length>0)}function Xo(a){return Ut(a)&&Rt(a.vadChunkSeconds)&&a.vadChunkSeconds>0&&Rt(a.embeddingWindowSeconds)&&a.embeddingWindowSeconds>0&&Rt(a.embeddingShiftSeconds)&&a.embeddingShiftSeconds>0&&Rt(a.maxSpeakers)&&Number.isSafeInteger(a.maxSpeakers)&&a.maxSpeakers>0&&(a.precision==="auto"||a.precision==="float16"||a.precision==="float32")&&(a.backend==="auto"||a.backend==="webgpu"||a.backend==="wasm")}function Jo(a){if(!Ut(a)||typeof a.type!="string"||typeof a.requestId!="string"||a.requestId.length===0)return!1;switch(a.type){case"initialize":return Ko(a.manifest)&&Xo(a.options);case"diarize":return(a.audio instanceof Blob||a.audio instanceof ReadableStream)&&typeof a.fileName=="string";case"cancel":return typeof a.targetRequestId=="string"&&a.targetRequestId.length>0;default:return!1}}class ut extends Error{url;phase;attempt;status;retryAfterMs;retryable;detail;constructor(e){const t=e.status===void 0?"":` (HTTP ${e.status})`,r=e.attempt===void 0?"":` on attempt ${e.attempt}`,n=e.detail===void 0?"":`: ${e.detail}`;super(`Model ${e.phase} failed for ${e.url}${t}${r}${n}`,e.cause===void 0?void 0:{cause:e.cause}),this.name="ModelTransportError",this.url=e.url,this.phase=e.phase,this.attempt=e.attempt,this.status=e.status,this.retryAfterMs=e.retryAfterMs,this.retryable=e.retryable,this.detail=e.detail}}class Zo{constructor(e,t){this.networkFetch=e,this.options=t,this.now=t.now??Date.now,this.fetch=this.fetchModelAsset.bind(this)}networkFetch;options;fetch;controller=new AbortController;activeBodies=new Set;now;cancellation;async cancel(e){if(this.cancellation!==void 0)return await this.cancellation;this.controller.signal.aborted||this.controller.abort(e),this.cancellation=Promise.allSettled([...this.activeBodies].map(t=>t.cancel(e))).then(()=>{}),await this.cancellation}async fetchModelAsset(e,t){const r=nu(e),n=au([this.controller.signal,this.options.signal,e instanceof Request?e.signal:void 0,t?.signal]);let s;try{s=await this.networkFetch(e,{...t,signal:n.signal})}catch(i){throw n.dispose(),n.signal.aborted?ua(n.signal.reason):new ut({url:r,phase:"request",attempt:this.options.attempt,retryable:!0,detail:yi(i),cause:i})}if(n.signal.aborted){try{await s.body?.cancel(n.signal.reason)}finally{n.dispose()}throw ua(n.signal.reason)}if(!s.ok){n.dispose();try{await s.body?.cancel()}catch{}const i=tu(s.headers.get("retry-after"),this.now());throw new ut({url:r,phase:"response",attempt:this.options.attempt,status:s.status,...i===void 0?{}:{retryAfterMs:i},retryable:eu(s.status),detail:s.statusText||"request was not successful"})}return s.body===null?(n.dispose(),s):this.wrapBody(s,r,n)}wrapBody(e,t,r){const n=e.body.getReader();let s=!1,i=!1,o;const u=()=>{s||(s=!0,this.activeBodies.delete(c),r.dispose(),n.releaseLock())},c={cancel:async f=>{if(!(s||i)){i=!0,o=f;try{await n.cancel(f)}finally{u()}}}};this.activeBodies.add(c);const l=new ReadableStream({pull:async f=>{try{const d=await n.read();if(i){f.error(ua(o));return}if(d.done){u(),f.close();return}f.enqueue(d.value)}catch(d){if(s||u(),r.signal.aborted){f.error(ua(r.signal.reason));return}f.error(bi(t,d,this.options.attempt))}},cancel:async f=>{if(!s){i=!0,o=f;try{await n.cancel(f)}finally{u()}}}});return ru(e,l)}}function bi(a,e,t){return e instanceof ut?e:new ut({url:a,phase:"body",...t===void 0?{}:{attempt:t},retryable:!0,detail:yi(e),cause:e})}function Bt(a,e,t){return new ut({url:a,phase:"body",retryable:!0,detail:`response ended after ${e} bytes; expected ${t}`})}function eu(a){return a===408||a===425||a===429||a>=500&&a<=599}function tu(a,e){if(a===null)return;const t=a.trim();if(/^\d+$/.test(t)){const n=Number(t);return Number.isSafeInteger(n)?n*1e3:void 0}const r=Date.parse(t);return Number.isFinite(r)?Math.max(0,r-e):void 0}function au(a){const e=a.filter(n=>n!=null);if(e.length===1)return{signal:e[0],dispose:()=>{}};const t=new AbortController,r=[];for(const n of e){const s=()=>{t.signal.aborted||t.abort(n.reason)};if(n.aborted){s();break}n.addEventListener("abort",s,{once:!0}),r.push({signal:n,listener:s})}return{signal:t.signal,dispose:()=>{for(const{signal:n,listener:s}of r)n.removeEventListener("abort",s)}}}function ru(a,e){return new Response(e,{status:a.status,statusText:a.statusText,headers:a.headers})}function nu(a){const e=a instanceof Request?a.url:a.toString();return new URL(e,globalThis.location?.href??"http://localhost/").href}function ua(a){return a??new DOMException("The operation was aborted","AbortError")}function yi(a){return a instanceof Error?a.message:String(a)}async function vi(a,e,t=fetch){const r=await t(a);if(!r.ok)throw new Error(`Failed to load model manifest ${a}: HTTP ${r.status}`);const n=await r.arrayBuffer();if(e!==void 0){if(iu(e,"model manifest"),n.byteLength!==e.byteLength)throw n.byteLength<e.byteLength?Bt(a,n.byteLength,e.byteLength):new Error(`Model manifest ${a} has ${n.byteLength} bytes; expected ${e.byteLength}`);const i=ou(await crypto.subtle.digest("SHA-256",n));if(i!==e.sha256.toLowerCase())throw new Error(`Model manifest SHA-256 mismatch for ${a}: ${i}`)}const s=JSON.parse(new TextDecoder().decode(n));return su(s),s}function Ei(a,e,t){const r=e.models.vad,n=r.precisions[t];return{precision:t,batchSize:r.batchSize,weights:He(a,n.lstm.weights),metadata:He(a,n.lstm.metadata),directWebGpu:{frontendMetadata:He(a,n.frontend.metadata),frontendWeights:He(a,n.frontend.weights),tailMetadata:He(a,n.tail.metadata),tailWeights:He(a,n.tail.weights),explicitGpuBytes:n.explicitGpuBufferBytes}}}function Pi(a,e,t){const r=e.models.embedding,n=r.precisions[t];return{precision:t,batchSize:r.batchSize,metadata:He(a,n.metadata),weights:He(a,n.weights),explicitGpuBufferBytes:n.explicitGpuBufferBytes}}function He(a,e){return{url:new URL(e.file,a).toString(),byteLength:e.byteLength,sha256:e.sha256}}function su(a){const e=fe(a,"model manifest");we(e.schemaVersion,"schemaVersion",1),we(e.runtimeAbi,"runtimeAbi",1),ki(e.bundleVersion,"bundleVersion");const t=fe(e.models,"models"),r=fe(t.vad,"models.vad");Da(r.id,"models.vad.id","pyannote-segmentation-3.0"),we(r.batchSize,"models.vad.batchSize",8),we(r.chunkSamples,"models.vad.chunkSamples",16e4),we(r.outputFrames,"models.vad.outputFrames",589),we(r.outputClasses,"models.vad.outputClasses",7);const n=fe(r.precisions,"models.vad.precisions");Wn(n.float16,"float16"),Wn(n.float32,"float32");const s=fe(t.embedding,"models.embedding");Da(s.id,"models.embedding.id","campplus"),we(s.batchSize,"models.embedding.batchSize",32),we(s.frames,"models.embedding.frames",150),we(s.featureDimension,"models.embedding.featureDimension",80),we(s.embeddingDimension,"models.embedding.embeddingDimension",192);const i=fe(s.precisions,"models.embedding.precisions");qn(i.float16,"float16"),qn(i.float32,"float32"),fe(e.sources,"sources")}function Wn(a,e){const t=`models.vad.precisions.${e}`,r=fe(a,t);Da(r.format,`${t}.format`,e==="float16"?"senko-pyannote-direct-webgpu-f16-v1":"senko-pyannote-direct-webgpu-f32-v1"),Ja(r.frontend,`${t}.frontend`),Ja(r.lstm,`${t}.lstm`),Ja(r.tail,`${t}.tail`),Oa(r.explicitGpuBufferBytes,`${t}.explicitGpuBufferBytes`)}function qn(a,e){const t=`models.embedding.precisions.${e}`,r=fe(a,t);Da(r.format,`${t}.format`,e==="float16"?"senko-campplus-direct-webgpu-f16-v1":"senko-campplus-direct-webgpu-f32-v1"),Ta(r.metadata,`${t}.metadata`),Ta(r.weights,`${t}.weights`),Oa(r.explicitGpuBufferBytes,`${t}.explicitGpuBufferBytes`)}function Ja(a,e){const t=fe(a,e);Ta(t.metadata,`${e}.metadata`),Ta(t.weights,`${e}.weights`)}function Ta(a,e){const t=fe(a,e);if(ki(t.file,`${e}.file`),Oa(t.byteLength,`${e}.byteLength`),typeof t.sha256!="string"||!/^[0-9a-f]{64}$/i.test(t.sha256))throw new Error(`${e}.sha256 must be a 64-character hexadecimal digest`)}function iu(a,e){if(Oa(a.byteLength,`${e}.byteLength`),!/^[0-9a-f]{64}$/i.test(a.sha256))throw new Error(`${e}.sha256 must be a 64-character hexadecimal digest`)}function fe(a,e){if(typeof a!="object"||a===null||Array.isArray(a))throw new Error(`${e} must be an object`);return a}function ki(a,e){if(typeof a!="string"||a.length===0)throw new Error(`${e} must be a non-empty string`)}function Da(a,e,t){if(a!==t)throw new Error(`${e} must be '${t}'`)}function we(a,e,t){if(a!==t)throw new Error(`${e} must be ${t}`)}function Oa(a,e){if(!Number.isSafeInteger(a)||a<=0)throw new Error(`${e} must be a positive safe integer`)}function ou(a){let e="";for(const t of new Uint8Array(a))e+=t.toString(16).padStart(2,"0");return e}const uu=new Uint32Array([1779033703,3144134277,1013904242,2773480762,1359893119,2600822924,528734635,1541459225]),cu=new Uint32Array([1116352408,1899447441,3049323471,3921009573,961987163,1508970993,2453635748,2870763221,3624381080,310598401,607225278,1426881987,1925078388,2162078206,2614888103,3248222580,3835390401,4022224774,264347078,604807628,770255983,1249150122,1555081692,1996064986,2554220882,2821834349,2952996808,3210313671,3336571891,3584528711,113926993,338241895,666307205,773529912,1294757372,1396182291,1695183700,1986661051,2177026350,2456956037,2730485921,2820302411,3259730800,3345764771,3516065817,3600352804,4094571909,275423344,430227734,506948616,659060556,883997877,958139571,1322822218,1537002063,1747873779,1955562222,2024104815,2227730452,2361852424,2428436474,2756734187,3204031479,3329325298]),Mt=64;class ke{state=uu.slice();pending=new Uint8Array(Mt);schedule=new Uint32Array(64);pendingBytes=0;totalBytes=0;finished=!1;update(e){if(this.finished)throw new Error("SHA-256 digest has already been finalized");if(e.byteLength===0)return this;if(this.totalBytes+=e.byteLength,!Number.isSafeInteger(this.totalBytes))throw new RangeError("SHA-256 input is too large for exact JavaScript length accounting");let t=0;if(this.pendingBytes>0){const r=Math.min(Mt-this.pendingBytes,e.byteLength);this.pending.set(e.subarray(0,r),this.pendingBytes),this.pendingBytes+=r,t+=r,this.pendingBytes===Mt&&(this.compress(this.pending,0),this.pendingBytes=0)}for(;t+Mt<=e.byteLength;)this.compress(e,t),t+=Mt;if(t<e.byteLength){const r=e.subarray(t);this.pending.set(r,0),this.pendingBytes=r.byteLength}return this}digest(){if(this.finished)throw new Error("SHA-256 digest has already been finalized");this.finished=!0,this.pending[this.pendingBytes]=128,this.pending.fill(0,this.pendingBytes+1),this.pendingBytes>=56&&(this.compress(this.pending,0),this.pending.fill(0));const e=this.totalBytes*8,t=Math.floor(e/4294967296),r=e>>>0,n=new DataView(this.pending.buffer);n.setUint32(56,t,!1),n.setUint32(60,r,!1),this.compress(this.pending,0);const s=new Uint8Array(32),i=new DataView(s.buffer);for(let o=0;o<this.state.length;o+=1)i.setUint32(o*4,this.state[o],!1);return s}digestHex(){return Br(this.digest())}static hex(e){return new ke().update(e).digestHex()}compress(e,t){const r=this.schedule;for(let d=0;d<16;d+=1){const p=t+d*4;r[d]=(e[p]<<24|e[p+1]<<16|e[p+2]<<8|e[p+3])>>>0}for(let d=16;d<64;d+=1){const p=r[d-15],h=r[d-2],g=be(p,7)^be(p,18)^p>>>3,A=be(h,17)^be(h,19)^h>>>10;r[d]=r[d-16]+g+r[d-7]+A>>>0}let n=this.state[0],s=this.state[1],i=this.state[2],o=this.state[3],u=this.state[4],c=this.state[5],l=this.state[6],f=this.state[7];for(let d=0;d<64;d+=1){const p=be(u,6)^be(u,11)^be(u,25),h=u&c^~u&l,g=f+p+h+cu[d]+r[d]>>>0,A=be(n,2)^be(n,13)^be(n,22),m=n&s^n&i^s&i,_=A+m>>>0;f=l,l=c,c=u,u=o+g>>>0,o=i,i=s,s=n,n=g+_>>>0}this.state[0]=this.state[0]+n>>>0,this.state[1]=this.state[1]+s>>>0,this.state[2]=this.state[2]+i>>>0,this.state[3]=this.state[3]+o>>>0,this.state[4]=this.state[4]+u>>>0,this.state[5]=this.state[5]+c>>>0,this.state[6]=this.state[6]+l>>>0,this.state[7]=this.state[7]+f>>>0}}function Br(a){let e="";for(const t of a)e+=t.toString(16).padStart(2,"0");return e}function be(a,e){return(a>>>e|a<<32-e)>>>0}const Bi=new WeakMap;function Qn(a,e){return Bi.set(a,{byteLength:e.byteLength,sha256:e.sha256.toLowerCase()}),a}function Si(a){return Bi.get(a)}const lu="senko-web:models:",fu=`${lu}v1:`,Ci="x-senko-web-cache-format",xi="x-senko-web-sha256",Mi="x-senko-web-byte-length",$i="1",hu=9;class du{fetch;assets=new Map;activeNetworkLoads=new Set;ignoredCacheUrls=new Set;pendingCacheWrites=new Set;cachePromise;networkFetch;cacheCorruptionDetected=!1;constructor(e,t={}){Hn(e),this.registerAssets([e]),this.networkFetch=t.fetch??globalThis.fetch.bind(globalThis);const r=t.cacheStorage??(typeof globalThis.caches>"u"?void 0:globalThis.caches);this.cachePromise=r===void 0?Promise.resolve(void 0):r.open(`${fu}${e.sha256.toLowerCase()}`).catch(()=>{}),this.fetch=this.fetchAsset.bind(this)}registerAssets(e){for(const t of e){Hn(t);const r=Jr(t.url),n={url:r,byteLength:t.byteLength,sha256:t.sha256.toLowerCase()},s=this.assets.get(r);if(s!==void 0&&(s.byteLength!==n.byteLength||s.sha256!==n.sha256))throw new Error(`Conflicting integrity records for model asset ${r}`);this.assets.set(r,n)}}consumeCacheCorruption(){const e=this.cacheCorruptionDetected;return this.cacheCorruptionDetected=!1,e}get maximumCorruptionRetries(){return Math.min(hu,this.assets.size)}async settle(){for(;this.pendingCacheWrites.size>0;)await Promise.all([...this.pendingCacheWrites])}async cancelInFlight(e){await Promise.allSettled([...this.activeNetworkLoads].map(t=>t.cancel(e))),await this.settle()}async fetchAsset(e,t){const r=gu(e),n=this.assets.get(r);if(n===void 0)throw new Error(`Refusing to fetch unpinned model asset ${r}`);if(mu(e,t)!=="GET")throw new Error(`Model assets must be fetched with GET: ${r}`);const s=await this.cachePromise;if(s!==void 0&&!this.ignoredCacheUrls.has(r)){let u;try{u=await s.match(r,{ignoreVary:!0})}catch{u=void 0}if(u!==void 0){if(pu(u,n)&&u.body!==null)return this.verifiedCacheResponse(s,r,u,n);try{await s.delete(r,{ignoreVary:!0})}catch{}}}const i=s===void 0?t:{...t,cache:"no-store"},o=await this.networkFetch(e,i);return o.status!==200||o.body===null?o:this.streamingNetworkResponse(s,r,o,n)}verifiedCacheResponse(e,t,r,n){const s=r.body.getReader(),i=new ke;let o=0,u=!1,c=!1;const l=()=>{c||(c=!0,s.releaseLock())},f=async h=>{this.cacheCorruptionDetected=!0,this.ignoredCacheUrls.add(t);try{await e.delete(t,{ignoreVary:!0})}catch{}return new Error(h)},d=async(h,g)=>{const A=await f(g);try{await s.cancel(A)}catch{}finally{l()}h.error(A)},p=new ReadableStream({pull:async h=>{let g;try{g=await s.read()}catch{if(u){l();return}await d(h,`Cached model asset ${t} could not be read`);return}if(u){l();return}if(g.done){if(o!==n.byteLength){await d(h,`Cached model asset ${t} has ${o} bytes; expected ${n.byteLength}`);return}const m=i.digestHex();if(m!==n.sha256){await d(h,`Cached model asset SHA-256 mismatch for ${t}: ${m}`);return}l(),h.close();return}const A=g.value;if(o+=A.byteLength,o>n.byteLength){await d(h,`Cached model asset ${t} is longer than its pinned byte length`);return}i.update(A),h.enqueue(A)},cancel:async h=>{u=!0;try{await s.cancel(h)}finally{l()}}});return Qn(Za(r,p,n,!1),n)}streamingNetworkResponse(e,t,r,n){const s=r.body.getReader(),i=new TransformStream,o=e===void 0?void 0:new TransformStream,u=i.writable.getWriter(),c=o?.writable.getWriter(),l=new ke;let f=0,d=c!==void 0,p;const h={cancel:_=>(p??=Promise.allSettled([s.cancel(_),u.abort(_),...c===void 0?[]:[c.abort(_)]]).then(()=>{}),d=!1,p)};this.activeNetworkLoads.add(h);const g=e===void 0||o===void 0||c===void 0?void 0:e.put(t,Za(r,o.readable,n,!0)).catch(async _=>{d=!1;try{await c.abort(_)}catch{}}),A=(async()=>{try{for(;;){let w;try{w=await s.read()}catch(y){throw bi(t,y)}if(w.done)break;const b=w.value;if(f+=b.byteLength,f>n.byteLength)throw new Error(`Model asset ${t} is longer than its pinned byte length`);if(l.update(b),await u.write(b),d&&c!==void 0)try{await c.write(b)}catch{d=!1}}if(f!==n.byteLength)throw Bt(t,f,n.byteLength);const _=l.digestHex();if(_!==n.sha256)throw new Error(`Model asset SHA-256 mismatch for ${t}: ${_}`);if(await u.close(),d&&c!==void 0)try{await c.close()}catch{d=!1}}catch(_){throw await h.cancel(_),_}finally{this.activeNetworkLoads.delete(h),s.releaseLock(),u.releaseLock(),c?.releaseLock()}})(),m=Promise.allSettled([A,...g===void 0?[]:[g]]).then(()=>{});return this.pendingCacheWrites.add(m),m.then(()=>this.pendingCacheWrites.delete(m)),Qn(Za(r,i.readable,n,!1),n)}}function pu(a,e){return a.ok&&a.headers.get(Ci)===$i&&a.headers.get(xi)?.toLowerCase()===e.sha256&&a.headers.get(Mi)===String(e.byteLength)}function Za(a,e,t,r){const n=new Headers(a.headers);return n.delete("content-encoding"),n.set("content-length",String(t.byteLength)),r&&(n.set(Ci,$i),n.set(xi,t.sha256),n.set(Mi,String(t.byteLength))),new Response(e,{status:a.status,statusText:a.statusText,headers:n})}function gu(a){const e=a instanceof Request?a.url:a.toString();return Jr(e)}function mu(a,e){return(e?.method??(a instanceof Request?a.method:"GET")).toUpperCase()}function Jr(a){return new URL(a,globalThis.location?.href??"http://localhost/").href}function Hn(a){if(!Number.isSafeInteger(a.byteLength)||a.byteLength<=0)throw new TypeError("Model asset byteLength must be a positive integer");if(!/^[0-9a-f]{64}$/i.test(a.sha256))throw new TypeError("Model asset sha256 must be a 64-character hexadecimal digest");Jr(a.url)}const jn=256;class _u{constructor(e,t){if(this.byteLength=t,!Number.isSafeInteger(t)||t<=0||t%jn!==0)throw new RangeError("CAM++ activation arena size must be a positive 256-byte multiple");if(t>e.limits.maxBufferSize||t>e.limits.maxStorageBufferBindingSize)throw new Error("CAM++ activation arena exceeds this WebGPU device's buffer limits");this.buffer=e.createBuffer({label:"senko-campplus-activation-arena",size:t,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST|GPUBufferUsage.COPY_SRC})}byteLength;buffer;destroyed=!1;slice(e,t,r){if(this.destroyed)throw new Error("CAM++ activation arena has been destroyed");if(!Number.isSafeInteger(t)||!Number.isSafeInteger(r)||t<0||r<=0||t%jn!==0||r%4!==0||t+r>this.byteLength)throw new RangeError(`Invalid CAM++ activation slice ${e}`);return{label:e,byteOffset:t,byteLength:r}}upload(e,t,r){if(this.destroyed)throw new Error("CAM++ activation arena has been destroyed");if(r.byteLength>t.byteLength||r.byteLength%4!==0)throw new RangeError(`Upload does not fit CAM++ activation slice ${t.label}`);e.queue.writeBuffer(this.buffer,t.byteOffset,r)}destroy(){this.destroyed||(this.destroyed=!0,this.buffer.destroy())}}const Au=/^[0-9a-f]{64}$/,Yn=256,Ea=256;function Li(a){const e=G(a,"metadata");if(Z(e.schema,"metadata.schema")!=="senko.campplus.webgpu-pack")throw new Error("Unsupported CAM++ package schema");if(Ft(e.format_version,"metadata.format_version")!==1)throw new Error("Unsupported CAM++ package format version");const t=G(e.source,"metadata.source"),r={file:Z(t.file,"metadata.source.file"),byteLength:D(t.byte_length,"metadata.source.byte_length"),sha256:er(t.sha256,"metadata.source.sha256")},n=G(e.binary,"metadata.binary"),s={file:Z(n.file,"metadata.binary.file"),byteLength:D(n.byte_length,"metadata.binary.byte_length"),sha256:er(n.sha256,"metadata.binary.sha256"),payloadSha256:er(n.payload_sha256,"metadata.binary.payload_sha256"),headerBytes:Ft(n.header_bytes,"metadata.binary.header_bytes"),sectionAlignment:Ft(n.section_alignment,"metadata.binary.section_alignment"),sectionCount:D(n.section_count,"metadata.binary.section_count")};if(s.headerBytes!==Yn||s.sectionAlignment!==Ea)throw new Error("CAM++ package v1 requires a 256-byte header and section alignment");if(s.byteLength%Ea!==0)throw new Error("CAM++ binary length must be section aligned");const i=G(e.contract,"metadata.contract"),o=zt(i.internal_dtype,["float16","float32"],"metadata.contract.internal_dtype");if(i.channel_tile!==4)throw new Error("CAM++ package requires four-channel packing");if(i.weights_are_batch_independent!==!0)throw new Error("CAM++ packed weights must be batch independent");const u=G(i.input,"metadata.contract.input"),c=G(i.output,"metadata.contract.output");if(u.dtype!=="float32"||c.dtype!=="float32")throw new Error("CAM++ package API boundaries must be FP32");const l=Vn(u.shape,"metadata.contract.input.shape"),f=Vn(c.shape,"metadata.contract.output.shape");if(l.length!==3||l[0]<=0||l[1]!==150||l[2]!==80)throw new Error("CAM++ input shape must be [batch,150,80]");if(f.length!==2||f[0]!==l[0]||f[1]!==192)throw new Error("CAM++ output shape must be [batch,192]");const d=Re(i.required_webgpu_features,"metadata.contract.required_webgpu_features"),p=o==="float16"?["shader-f16"]:[];if(d.length!==p.length||d.some((_,w)=>_!==p[w]))throw new Error(`CAM++ ${o} package has incompatible required WebGPU features`);const h=wu(e.sections,s,o),g=new Map(h.map(_=>[_.id,_])),A=yu(e.fused_program,g),m=vu(e.memory,s.byteLength,l[0]);return{source:r,binary:{...s,headerBytes:Yn,sectionAlignment:Ea},contract:{inputShape:[l[0],150,80],outputShape:[f[0],192],internalDtype:o,requiredWebGpuFeatures:o==="float16"?["shader-f16"]:[]},memory:m,sections:h,fusedProgram:A}}function wu(a,e,t){const r=Re(a,"metadata.sections");if(r.length!==e.sectionCount)throw new Error("CAM++ metadata section count does not match its binary declaration");const n=new Set,s=r.map((o,u)=>{const c=`metadata.sections[${u}]`,l=G(o,c),f=Z(l.id,`${c}.id`);if(n.has(f))throw new Error(`Duplicate CAM++ section id: ${f}`);n.add(f);const d=zt(l.kind,["conv_weight","conv_bias","batch_norm_affine"],`${c}.kind`),p=zt(l.dtype,["float16","float32"],`${c}.dtype`),h=zt(l.layout,["K_O4_I4_I_O","O4","C4_SCALE_SHIFT"],`${c}.layout`),g=D(l.byte_offset,`${c}.byte_offset`),A=D(l.byte_length,`${c}.byte_length`),m=D(l.element_count,`${c}.element_count`),_=Kn(l.logical_shape,`${c}.logical_shape`),w=Kn(l.packed_shape,`${c}.packed_shape`);if(g<e.headerBytes||g%e.sectionAlignment!==0)throw new Error(`${c} is not aligned after the package header`);if(A%4!==0||g+A>e.byteLength)throw new Error(`${c} has an invalid byte range`);if(A!==m*(p==="float16"?2:4)||Ti(w)!==m)throw new Error(`${c} byte length and packed shape disagree`);return bu(c,d,p,h,_,w,t),{id:f,kind:d,byteOffset:g,byteLength:A,elementCount:m,dtype:p,logicalShape:_,packedShape:w,layout:h}}),i=[...s].sort((o,u)=>o.byteOffset-u.byteOffset);for(let o=1;o<i.length;o+=1){const u=i[o-1],c=i[o];if(c.byteOffset<u.byteOffset+u.byteLength)throw new Error(`CAM++ sections overlap: ${u.id} and ${c.id}`)}return s}function bu(a,e,t,r,n,s,i){if(e==="conv_weight"){if(t!==i||r!=="K_O4_I4_I_O"||n.length<3)throw new Error(`${a} is not a packed ${i} convolution weight`);const u=[Ti(n.slice(2)),ca(n[0],4),ca(n[1],4),4,4];if(!tr(s,u))throw new Error(`${a} has an invalid weight tile shape`);return}if(e==="conv_bias"){if(t!==i||r!=="O4"||n.length!==1||!tr(s,[ca(n[0],4),4]))throw new Error(`${a} is not a packed ${i} convolution bias`);return}if(t!=="float32"||r!=="C4_SCALE_SHIFT"||n.length!==2||n[1]!==2||!tr(s,[ca(n[0],4),2,4]))throw new Error(`${a} is not a packed FP32 BatchNorm affine`)}function yu(a,e){const t=G(a,"metadata.fused_program"),r=G(t.head,"metadata.fused_program.head"),n=Re(r.convolutions,"metadata.fused_program.head.convolutions").map((f,d)=>Ne(f,`metadata.fused_program.head.convolutions[${d}]`,e)),s=G(t.tdnn,"metadata.fused_program.tdnn"),i=Ne(s.convolution,"metadata.fused_program.tdnn.convolution",e),o=Re(t.blocks,"metadata.fused_program.blocks").map((f,d)=>{const p=`metadata.fused_program.blocks[${d}]`,h=G(f,p),g=Re(h.layers,`${p}.layers`).map((A,m)=>{const _=`${p}.layers[${m}]`,w=G(A,_),b=Z(w.preactivation_affine,`${_}.preactivation_affine`);return Nt(e,b,"batch_norm_affine",_),{id:Z(w.id,`${_}.id`),layer:D(w.layer,`${_}.layer`),inputChannels:D(w.input_channels,`${_}.input_channels`),appendChannel:D(w.append_channel,`${_}.append_channel`),bottleneckChannels:D(w.bottleneck_channels,`${_}.bottleneck_channels`),outputChannels:D(w.output_channels,`${_}.output_channels`),frames:D(w.frames,`${_}.frames`),preactivationAffine:b,bottleneck:Ne(w.bottleneck,`${_}.bottleneck`,e),local:Ne(w.local,`${_}.local`,e),localDilation:D(w.local_dilation,`${_}.local_dilation`),attention1:Ne(w.attention1,`${_}.attention1`,e),attention2:Ne(w.attention2,`${_}.attention2`,e)}});return{id:Z(h.id,`${p}.id`),layers:g}}),u=Re(t.transits,"metadata.fused_program.transits").map((f,d)=>{const p=`metadata.fused_program.transits[${d}]`,h=G(f,p),g=Z(h.preactivation_affine,`${p}.preactivation_affine`);return Nt(e,g,"batch_norm_affine",p),{id:Z(h.id,`${p}.id`),preactivationAffine:g,pointwise:Ne(h.pointwise,`${p}.pointwise`,e),epilogue:zt(h.epilogue,["identity","relu"],`${p}.epilogue`)}}),c=G(t.final,"metadata.fused_program.final"),l=Z(c.output_affine,"metadata.fused_program.final.output_affine");return Nt(e,l,"batch_norm_affine","metadata.fused_program.final"),{headConvolutions:n,tdnn:i,blocks:o,transits:u,finalDense:Ne(c.dense,"metadata.fused_program.final.dense",e),finalOutputAffine:l}}function Ne(a,e,t){const r=G(a,e),n=Z(r.weight,`${e}.weight`),s=Z(r.bias,`${e}.bias`),i=Nt(t,n,"conv_weight",e),o=Nt(t,s,"conv_bias",e);if(i.logicalShape[0]!==o.logicalShape[0])throw new Error(`${e} weight and bias output channels disagree`);return{weight:n,bias:s}}function vu(a,e,t){const r=G(a,"metadata.memory"),n=G(r.planned_webgpu,"metadata.memory.planned_webgpu"),s=G(n.recommended,"metadata.memory.planned_webgpu.recommended"),i={frontendMicrobatch:D(s.frontend_microbatch,"metadata.memory.planned_webgpu.recommended.frontend_microbatch"),activationArenaBytes:D(s.activation_arena_bytes,"metadata.memory.planned_webgpu.recommended.activation_arena_bytes"),weightBufferBytes:D(s.weight_buffer_bytes,"metadata.memory.planned_webgpu.recommended.weight_buffer_bytes"),minimumResidentGpuBytes:D(s.minimum_resident_gpu_bytes,"metadata.memory.planned_webgpu.recommended.minimum_resident_gpu_bytes")};if(i.frontendMicrobatch!==t||i.weightBufferBytes!==e||i.minimumResidentGpuBytes!==i.activationArenaBytes+e||i.activationArenaBytes%Ea!==0)throw new Error("CAM++ recommended memory plan is internally inconsistent");const o=Re(n.frontend_microbatch_tradeoffs,"metadata.memory.planned_webgpu.frontend_microbatch_tradeoffs").map((u,c)=>{const l=`metadata.memory.planned_webgpu.frontend_microbatch_tradeoffs[${c}]`,f=G(u,l),d=D(f.activation_arena_bytes,`${l}.activation_arena_bytes`),p=D(f.minimum_resident_gpu_bytes,`${l}.minimum_resident_gpu_bytes`);if(p!==d+e)throw new Error(`${l} has inconsistent resident memory accounting`);return{frontendMicrobatch:D(f.frontend_microbatch,`${l}.frontend_microbatch`),activationArenaBytes:d,minimumResidentGpuBytes:p,frontendTdnnDispatches:D(f.frontend_tdnn_dispatches,`${l}.frontend_tdnn_dispatches`)}});return{...i,tradeoffs:o}}function Nt(a,e,t,r){const n=a.get(e);if(n===void 0||n.kind!==t)throw new Error(`${r} references missing or incompatible section ${e}`);return n}function G(a,e){if(typeof a!="object"||a===null||Array.isArray(a))throw new TypeError(`${e} must be an object`);return a}function Re(a,e){if(!Array.isArray(a))throw new TypeError(`${e} must be an array`);return a}function Z(a,e){if(typeof a!="string"||a.length===0)throw new TypeError(`${e} must be a non-empty string`);return a}function Ft(a,e){if(!Number.isSafeInteger(a))throw new TypeError(`${e} must be a safe integer`);return a}function D(a,e){const t=Ft(a,e);if(t<=0)throw new RangeError(`${e} must be positive`);return t}function Vn(a,e){return Re(a,e).map((t,r)=>Ft(t,`${e}[${r}]`))}function Kn(a,e){return Re(a,e).map((t,r)=>D(t,`${e}[${r}]`))}function er(a,e){const t=Z(a,e).toLowerCase();if(!Au.test(t))throw new TypeError(`${e} must be a SHA-256 digest`);return t}function zt(a,e,t){if(typeof a!="string"||!e.includes(a))throw new TypeError(`${t} must be one of ${e.join(", ")}`);return a}function Ti(a){return a.reduce((e,t)=>e*t,1)}function ca(a,e){return Math.floor((a+e-1)/e)}function tr(a,e){return a.length===e.length&&a.every((t,r)=>t===e[r])}const Eu="SNKCAMW1",It=256;class Zr{constructor(e,t,r){this.metadata=e,this.weightsBuffer=t,this.binaryUrl=r,this.sections=new Map(e.sections.map(n=>[n.id,n]))}metadata;weightsBuffer;binaryUrl;sections;destroyed=!1;static async load(e,t,r={}){const n=r.fetch??fetch;r.onProgress?.({stage:"metadata",loadedBytes:0,totalBytes:0});const s=await n(t);if(!s.ok)throw new Error(`CAM++ metadata request failed (${s.status} ${s.statusText})`);const i=Li(await s.json());Su(e,i);const o=Cu(i.binary.file,t),u=await n(o);if(!u.ok)throw new Error(`CAM++ binary request failed (${u.status} ${u.statusText})`);const c=await Pu(e,u,i,r.onProgress);return new Zr(i,c,o)}section(e){if(this.destroyed)throw new Error("CAM++ package has been destroyed");const t=this.sections.get(e);if(t===void 0)throw new Error(`Unknown CAM++ package section: ${e}`);return t}destroy(){this.destroyed||(this.destroyed=!0,this.weightsBuffer.destroy())}}async function Pu(a,e,t,r){const n=e.headers.get("content-length");if(n!==null&&Number(n)!==t.binary.byteLength)throw new Error("CAM++ response Content-Length does not match metadata");if(e.body===null)throw new Error("CAM++ binary response is not streamable");const s=a.createBuffer({label:"senko-campplus-packed-weights",size:t.binary.byteLength,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST}),i=e.body.getReader(),o=new Uint8Array(It),u=Si(e),c=u!==void 0&&u.byteLength===t.binary.byteLength&&u.sha256===t.binary.sha256.toLowerCase(),l=c?void 0:new ke,f=c?void 0:new ke;let d=0,p=0,h=new Uint8Array(0),g=0;try{for(r?.({stage:"weights",loadedBytes:0,totalBytes:t.binary.byteLength});;){const m=await i.read();if(m.done)break;const _=m.value;if(d+_.byteLength>t.binary.byteLength)throw new Error("CAM++ binary is longer than declared metadata");l?.update(_);const w=Math.max(0,It-d);if(w<_.byteLength&&f?.update(_.subarray(w)),d<It){const E=Math.min(_.byteLength,It-d);o.set(_.subarray(0,E),d)}let b=0;if(h.byteLength>0){const E=4-h.byteLength;if(_.byteLength<E){const P=new Uint8Array(h.byteLength+_.byteLength);P.set(h),P.set(_,h.byteLength),h=P,d+=_.byteLength;continue}const v=new Uint8Array(4);v.set(h),v.set(_.subarray(0,E),h.byteLength),a.queue.writeBuffer(s,p,v),p+=4,b=E,h=new Uint8Array(0)}const y=_.byteLength-b&-4;y>0&&(a.queue.writeBuffer(s,p,_.subarray(b,b+y)),p+=y,b+=y),b<_.byteLength&&(h=_.slice(b)),d+=_.byteLength,(d-g>=1024*1024||d===t.binary.byteLength)&&(g=d,r?.({stage:"weights",loadedBytes:d,totalBytes:t.binary.byteLength}))}if(d!==t.binary.byteLength||p!==d||h.byteLength>0)throw new Error("CAM++ binary ended before its declared aligned length");r?.({stage:"validation",loadedBytes:d,totalBytes:t.binary.byteLength});const A=ku(o);if(Bu(A,t),l!==void 0&&f!==void 0&&(f.digestHex()!==t.binary.payloadSha256||l.digestHex()!==t.binary.sha256))throw new Error("CAM++ binary SHA-256 validation failed");return s}catch(A){throw i.cancel(A).catch(()=>{}),s.destroy(),A}finally{i.releaseLock()}}function ku(a){if(a.byteLength<It)throw new Error("Truncated CAM++ package header");if(new TextDecoder("ascii",{fatal:!0}).decode(a.subarray(0,8))!==Eu)throw new Error("Invalid CAM++ package magic");const t=new DataView(a.buffer,a.byteOffset,a.byteLength),r=t.getBigUint64(24,!0);if(r>BigInt(Number.MAX_SAFE_INTEGER))throw new Error("CAM++ package length is outside JavaScript's exact integer range");return{formatVersion:t.getUint32(8,!0),headerBytes:t.getUint32(12,!0),sectionAlignment:t.getUint32(16,!0),sectionCount:t.getUint32(20,!0),totalBytes:Number(r),sourceSha256:Br(a.subarray(32,64)),payloadSha256:Br(a.subarray(64,96)),sourceBatch:t.getUint32(96,!0),frames:t.getUint32(100,!0),featureDim:t.getUint32(104,!0),embeddingDim:t.getUint32(108,!0)}}function Bu(a,e){const t=e.contract.inputShape;if(a.formatVersion!==1||a.headerBytes!==e.binary.headerBytes||a.sectionAlignment!==e.binary.sectionAlignment||a.sectionCount!==e.binary.sectionCount||a.totalBytes!==e.binary.byteLength||a.sourceSha256!==e.source.sha256||a.payloadSha256!==e.binary.payloadSha256||a.sourceBatch!==t[0]||a.frames!==t[1]||a.featureDim!==t[2]||a.embeddingDim!==e.contract.outputShape[1])throw new Error("CAM++ binary header does not match metadata")}function Su(a,e){for(const t of e.contract.requiredWebGpuFeatures)if(!a.features.has(t))throw new Error(`Raw CAM++ ${e.contract.internalDtype} package requires ${t}`);if(e.binary.byteLength>a.limits.maxStorageBufferBindingSize)throw new Error("CAM++ packed weights exceed maxStorageBufferBindingSize");if(e.binary.byteLength>a.limits.maxBufferSize)throw new Error("CAM++ packed weights exceed maxBufferSize");if(e.memory.activationArenaBytes>a.limits.maxStorageBufferBindingSize)throw new Error("CAM++ activation arena exceeds maxStorageBufferBindingSize");if(e.memory.activationArenaBytes>a.limits.maxBufferSize)throw new Error("CAM++ activation arena exceeds maxBufferSize")}function Cu(a,e){const t=new URL(e,globalThis.location?.href??"http://localhost/");return new URL(a,t).href}function te(a){return a==="float16"?2:4}function Ye(a,e){if(e==="float16")return a;const t=a.replace(/^\s*enable\s+f16;\s*/m,"").replace(/\bf16\b/g,"f32");if(/\bf16\b|enable\s+f16\s*;/.test(t))throw new Error("CAM++ FP32 WGSL still contains shader-f16 syntax");return t}const Vt=128,Me=128,Ze=32,en=992,Xn=en*8+Vt*16,Kt=64,Sr="direct-tile4-wg128",xu={"direct-tile1-wg128":{accumulation:"float32",outputTile:1,workgroupSize:128,weightSource:"direct"},"direct-tile2-wg128":{accumulation:"float32",outputTile:2,workgroupSize:128,weightSource:"direct"},"direct-tile4-wg128":{accumulation:"float16",outputTile:4,workgroupSize:128,weightSource:"direct"}};function Di(a){return xu[a]}function Mu(a,e,t){const r=Vt*a*16;return e==="direct"?r:en*a*4*te(t)+r}class Jn{constructor(e,t,r,n,s){this.label=e,this.pipeline=t,this.bindGroup=r,this.uniformBuffer=n,this.workgroups=s}label;pipeline;bindGroup;uniformBuffer;workgroups;gpuBufferBytes=Kt;destroyed=!1;encode(e,t){if(this.destroyed)throw new Error(`CAM++ dispatch ${this.label} has been destroyed`);const r=t===void 0?{label:this.label}:{label:this.label,timestampWrites:t},n=e.beginComputePass(r);n.setPipeline(this.pipeline),n.setBindGroup(0,this.bindGroup),n.dispatchWorkgroups(...this.workgroups),n.end()}record(e){if(this.destroyed)throw new Error(`CAM++ dispatch ${this.label} has been destroyed`);e.setPipeline(this.pipeline),e.setBindGroup(0,this.bindGroup),e.dispatchWorkgroups(...this.workgroups)}destroy(){this.destroyed||(this.destroyed=!0,this.uniformBuffer.destroy())}}class tn{constructor(e,t,r,n,s,i,o){this.device=e,this.gpuPackage=t,this.arena=r,this.bottleneckPipelines=n,this.bottleneckLayout=s,this.localCamPipeline=i,this.localCamLayout=o}device;gpuPackage;arena;bottleneckPipelines;bottleneckLayout;localCamPipeline;localCamLayout;static async create(e,t,r){const n=t.metadata.contract.internalDtype;if(e.limits.maxComputeInvocationsPerWorkgroup<Vt)throw new Error(`CAM++ dense kernels require ${Vt} workgroup lanes`);if(e.limits.maxComputeWorkgroupStorageSize<Xn)throw new Error(`CAM++ dense bottleneck requires ${Xn} workgroup bytes`);if(e.limits.maxStorageBuffersPerShaderStage<7)throw new Error("CAM++ local/CAM fusion requires seven storage buffers per shader stage");const s=e.createBindGroupLayout({label:"senko-campplus-dense-bottleneck-bindings",entries:es(4)}),i=e.createBindGroupLayout({label:"senko-campplus-dense-local-cam-bindings",entries:es(7)}),o=Di(Sr),u={...o,accumulation:n==="float32"?"float32":o.accumulation},[c,l]=await Promise.all([nr(e,`senko-campplus-dense-bottleneck-${Sr}`,Ye(rs(u),n),s),nr(e,"senko-campplus-dense-local-cam",Ye(Fu,n),i)]);return new tn(e,t,r,new Map([[sr(u.accumulation,u.outputTile,u.workgroupSize,u.weightSource),c]]),s,l,i)}async prepareBottleneckVariant(e,t=1,r=128,n="direct"){if(t===1&&e!=="float32")throw new Error("The tile-1 CAM++ variant supports FP32 accumulation only");if(r===96&&(t!==1||e!=="float32"))throw new Error("The 96-lane CAM++ variant supports tile-1 FP32 only");if(r===96&&n==="direct")throw new Error("The 96-lane CAM++ variant requires cached weights");if(n==="direct"&&e!=="float32"&&(t!==4||e!=="float16"))throw new Error("Direct CAM++ mixed precision requires tile-4 FP16 accumulation");if(t===4&&n!=="direct")throw new Error("The tile-4 CAM++ bottleneck requires direct weights");const s=Mu(t,n,this.gpuPackage.metadata.contract.internalDtype);if(this.device.limits.maxComputeWorkgroupStorageSize<s)throw new Error(`The tile-${t} CAM++ ${n} variant requires ${s} workgroup bytes`);const i=sr(e,t,r,n);if(this.bottleneckPipelines.has(i))return;const o=await nr(this.device,`senko-campplus-dense-bottleneck-tile${t}-wg${r}-${n}-${e}`,Ye(rs({accumulation:e,outputTile:t,workgroupSize:r,weightSource:n}),this.gpuPackage.metadata.contract.internalDtype),this.bottleneckLayout);this.bottleneckPipelines.set(i,o)}createBottleneckDispatch(e){const t=te(this.gpuPackage.metadata.contract.internalDtype);Zn(e,this.arena.byteLength,t);const r=this.convSection(e.layer.bottleneck,Me,e.layer.inputChannels,1),n=this.gpuPackage.section(e.layer.bottleneck.bias),s=this.gpuPackage.section(e.layer.preactivationAffine),i=e.accumulation??"float32",o=e.outputTile??1,u=e.workgroupSize??128,c=e.weightSource??"direct",l=this.bottleneckPipelines.get(sr(i,o,u,c));if(l===void 0)throw new Error(`CAM++ bottleneck tile${o}/wg${u}/${c}/${i} has not been prepared`);la(n,Me),$u(s,e.layer.inputChannels);const f=new Uint32Array([e.slab.byteOffset/t,e.scratch.byteOffset/t,e.doubledMean.byteOffset/t,e.batchSize,e.layer.inputChannels,e.slabChannels,e.layer.frames,Lu(e.layer.inputChannels,4),Me/4,0,0,0,0,0,0,0]),d=ts(this.device,`${e.label}-parameters`,f);try{const p=this.device.createBindGroup({label:`${e.label}-bindings`,layout:this.bottleneckLayout,entries:[as(this.arena),Ce(1,this.gpuPackage.weightsBuffer,r),Ce(2,this.gpuPackage.weightsBuffer,n),Ce(3,this.gpuPackage.weightsBuffer,s),{binding:4,resource:{buffer:d,size:Kt}}]});return new Jn(e.label,l,p,d,[Me/4/o,e.batchSize,1])}catch(p){throw d.destroy(),p}}createLocalCamDispatch(e){const t=te(this.gpuPackage.metadata.contract.internalDtype);if(Zn(e,this.arena.byteLength,t),e.layer.appendChannel+Ze>e.slabChannels)throw new Error(`${e.label} append exceeds its dense slab`);const r=this.convSection(e.layer.local,Ze,Me,3),n=this.gpuPackage.section(e.layer.local.bias),s=this.convSection(e.layer.attention1,64,Me,1),i=this.gpuPackage.section(e.layer.attention1.bias),o=this.convSection(e.layer.attention2,Ze,64,1),u=this.gpuPackage.section(e.layer.attention2.bias);la(n,Ze),la(i,64),la(u,Ze);const c=new Uint32Array([e.scratch.byteOffset/t,e.doubledMean.byteOffset/t,e.slab.byteOffset/t,e.batchSize,e.slabChannels,e.layer.frames,e.layer.appendChannel,e.layer.localDilation,0,0,0,0,0,0,0,0]),l=ts(this.device,`${e.label}-parameters`,c);try{const f=this.device.createBindGroup({label:`${e.label}-bindings`,layout:this.localCamLayout,entries:[as(this.arena),Ce(1,this.gpuPackage.weightsBuffer,r),Ce(2,this.gpuPackage.weightsBuffer,n),Ce(3,this.gpuPackage.weightsBuffer,s),Ce(4,this.gpuPackage.weightsBuffer,i),Ce(5,this.gpuPackage.weightsBuffer,o),Ce(6,this.gpuPackage.weightsBuffer,u),{binding:7,resource:{buffer:l,size:Kt}}]});return new Jn(e.label,this.localCamPipeline,f,l,[Ze/4,e.batchSize,1])}catch(f){throw l.destroy(),f}}convSection(e,t,r,n){const s=this.gpuPackage.section(e.weight);if(s.kind!=="conv_weight"||s.logicalShape.length!==3||s.logicalShape[0]!==t||s.logicalShape[1]!==r||s.logicalShape[2]!==n)throw new Error(`Unexpected CAM++ dense convolution section ${s.id}`);return s}}function Zn(a,e,t){const{layer:r}=a;if(!Number.isSafeInteger(a.batchSize)||a.batchSize<=0||!Number.isSafeInteger(a.slabChannels)||a.slabChannels<r.inputChannels||r.inputChannels>en||r.bottleneckChannels!==Me||r.outputChannels!==Ze||r.frames>Vt)throw new Error(`${a.label} has an unsupported dense-layer contract`);if(ar(a.slab,a.batchSize*a.slabChannels*r.frames*t,e),ar(a.scratch,a.batchSize*Me*r.frames*t,e),ar(a.doubledMean,a.batchSize*Me*t,e),rr(a.slab,a.scratch)||rr(a.slab,a.doubledMean)||rr(a.scratch,a.doubledMean))throw new Error(`${a.label} dense arena ranges overlap`)}function la(a,e){if(a.kind!=="conv_bias"||a.logicalShape[0]!==e)throw new Error(`Unexpected CAM++ dense bias section ${a.id}`)}function $u(a,e){if(a.kind!=="batch_norm_affine"||a.logicalShape[0]!==e)throw new Error(`Unexpected CAM++ dense affine section ${a.id}`)}function ar(a,e,t){if(a.byteOffset%256!==0||a.byteLength<e||a.byteOffset+a.byteLength>t)throw new RangeError(`CAM++ arena slice ${a.label} does not fit its dense tensor`)}function rr(a,e){return a.byteOffset<e.byteOffset+e.byteLength&&e.byteOffset<a.byteOffset+a.byteLength}function es(a){const e=[];for(let t=0;t<a;t+=1)e.push({binding:t,visibility:GPUShaderStage.COMPUTE,buffer:{type:t===0?"storage":"read-only-storage"}});return e.push({binding:a,visibility:GPUShaderStage.COMPUTE,buffer:{type:"uniform",minBindingSize:Kt}}),e}async function nr(a,e,t,r){const n=a.createShaderModule({label:e,code:t}),i=(await n.getCompilationInfo()).messages.filter(o=>o.type==="error");if(i.length>0)throw new Error(`${e} WGSL failed: ${i.map(o=>o.message).join("; ")}`);return a.createComputePipelineAsync({label:e,layout:a.createPipelineLayout({bindGroupLayouts:[r]}),compute:{module:n,entryPoint:"main"}})}function ts(a,e,t){const r=a.createBuffer({label:e,size:Kt,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});return a.queue.writeBuffer(r,0,t),r}function as(a){return{binding:0,resource:{buffer:a.buffer,size:a.byteLength}}}function Ce(a,e,t){return{binding:a,resource:{buffer:e,offset:t.byteOffset,size:t.byteLength}}}function Lu(a,e){return Math.floor((a+e-1)/e)}function sr(a,e,t=128,r="direct"){return`${e}:${t}:${r}:${a}`}function rs(a){const{accumulation:e,outputTile:t,workgroupSize:r,weightSource:n}=a;return t===1?n==="direct"?Du:r===96?Tu:an:n!=="direct"?Ri(e):t===2?Ru:Iu(e)}const an=`
enable f16;

struct Parameters {
  slab_offset: u32,
  scratch_offset: u32,
  doubled_mean_offset: u32,
  batch_size: u32,
  input_channels: u32,
  slab_channels: u32,
  frames: u32,
  input_groups: u32,
  output_groups: u32,
  reserved_0: u32,
  reserved_1: u32,
  reserved_2: u32,
  reserved_3: u32,
  reserved_4: u32,
  reserved_5: u32,
  reserved_6: u32,
}

@group(0) @binding(0) var<storage, read_write> arena: array<f16>;
@group(0) @binding(1) var<storage, read> weights: array<vec4<f16>>;
@group(0) @binding(2) var<storage, read> biases: array<vec4<f16>>;
@group(0) @binding(3) var<storage, read> affine: array<vec4<f32>>;
@group(0) @binding(4) var<uniform> parameters: Parameters;

var<workgroup> weight_cache: array<vec4<f16>, 992>;
var<workgroup> mean_reduction: array<vec4<f32>, 128>;

@compute @workgroup_size(128)
fn main(
  @builtin(local_invocation_id) local_id: vec3<u32>,
  @builtin(workgroup_id) workgroup_id: vec3<u32>,
) {
  let output_group = workgroup_id.x;
  let batch = workgroup_id.y;
  var cache_index = local_id.x;
  while (cache_index < parameters.input_channels) {
    let input_group = cache_index / 4u;
    let input_lane = cache_index & 3u;
    let packed_index =
      (output_group * parameters.input_groups + input_group) * 4u + input_lane;
    weight_cache[cache_index] = weights[packed_index];
    cache_index += 128u;
  }
  workgroupBarrier();

  let frame = local_id.x;
  var rounded = vec4<f16>(f16(0.0));
  if (frame < parameters.frames && batch < parameters.batch_size) {
    var accumulators = vec4<f32>(biases[output_group]);
    let batch_channel_base = batch * parameters.slab_channels;
    for (var input_group = 0u; input_group < parameters.input_groups; input_group += 1u) {
      let channel_base = input_group * 4u;
      let slab_index =
        parameters.slab_offset +
        ((batch_channel_base + channel_base) * parameters.frames + frame);
      let scale = affine[input_group * 2u];
      let shift = affine[input_group * 2u + 1u];
      let activated_0 = max(f16(f32(arena[slab_index]) * scale[0] + shift[0]), f16(0.0));
      let activated_1 = max(f16(f32(arena[slab_index + parameters.frames]) * scale[1] + shift[1]), f16(0.0));
      let activated_2 = max(f16(f32(arena[slab_index + 2u * parameters.frames]) * scale[2] + shift[2]), f16(0.0));
      let activated_3 = max(f16(f32(arena[slab_index + 3u * parameters.frames]) * scale[3] + shift[3]), f16(0.0));
      accumulators = fma(vec4<f32>(f32(activated_0)), vec4<f32>(weight_cache[channel_base]), accumulators);
      accumulators = fma(vec4<f32>(f32(activated_1)), vec4<f32>(weight_cache[channel_base + 1u]), accumulators);
      accumulators = fma(vec4<f32>(f32(activated_2)), vec4<f32>(weight_cache[channel_base + 2u]), accumulators);
      accumulators = fma(vec4<f32>(f32(activated_3)), vec4<f32>(weight_cache[channel_base + 3u]), accumulators);
    }
    rounded = max(vec4<f16>(accumulators), vec4<f16>(f16(0.0)));
    let output_channel_base = output_group * 4u;
    for (var lane = 0u; lane < 4u; lane += 1u) {
      let scratch_index =
        parameters.scratch_offset +
        ((batch * 128u + output_channel_base + lane) * parameters.frames + frame);
      arena[scratch_index] = rounded[lane];
    }
  }
  mean_reduction[local_id.x] = vec4<f32>(rounded);
  workgroupBarrier();

  var stride = 64u;
  loop {
    if (local_id.x < stride) {
      mean_reduction[local_id.x] += mean_reduction[local_id.x + stride];
    }
    workgroupBarrier();
    if (stride == 1u) { break; }
    stride /= 2u;
  }
  if (local_id.x == 0u) {
    let mean = vec4<f16>(mean_reduction[0] / f32(parameters.frames));
    let doubled = vec4<f16>(mean * vec4<f16>(f16(2.0)));
    let output_channel_base = output_group * 4u;
    for (var lane = 0u; lane < 4u; lane += 1u) {
      let mean_index =
        parameters.doubled_mean_offset + batch * 128u + output_channel_base + lane;
      arena[mean_index] = doubled[lane];
    }
  }
}
`,Tu=an.replace("array<vec4<f32>, 128>","array<vec4<f32>, 96>").replace("@workgroup_size(128)","@workgroup_size(96)").replace("cache_index += 128u;","cache_index += 96u;").replace(`  var stride = 64u;
  loop {
    if (local_id.x < stride) {
      mean_reduction[local_id.x] += mean_reduction[local_id.x + stride];
    }
    workgroupBarrier();`,`  if (local_id.x < 32u) {
    mean_reduction[local_id.x] += mean_reduction[local_id.x + 64u];
  }
  workgroupBarrier();
  var stride = 32u;
  loop {
    if (local_id.x < stride) {
      mean_reduction[local_id.x] += mean_reduction[local_id.x + stride];
    }
    workgroupBarrier();`),Du=an.replace(`var<workgroup> weight_cache: array<vec4<f16>, 992>;
`,"").replace(`  var cache_index = local_id.x;
  while (cache_index < parameters.input_channels) {
    let input_group = cache_index / 4u;
    let input_lane = cache_index & 3u;
    let packed_index =
      (output_group * parameters.input_groups + input_group) * 4u + input_lane;
    weight_cache[cache_index] = weights[packed_index];
    cache_index += 128u;
  }
  workgroupBarrier();
`,"").replaceAll("weight_cache[channel_base + 3u]","weights[(output_group * parameters.input_groups + input_group) * 4u + 3u]").replaceAll("weight_cache[channel_base + 2u]","weights[(output_group * parameters.input_groups + input_group) * 4u + 2u]").replaceAll("weight_cache[channel_base + 1u]","weights[(output_group * parameters.input_groups + input_group) * 4u + 1u]").replaceAll("weight_cache[channel_base]","weights[(output_group * parameters.input_groups + input_group) * 4u]"),Ru=`
enable f16;

struct Parameters {
  slab_offset: u32,
  scratch_offset: u32,
  doubled_mean_offset: u32,
  batch_size: u32,
  input_channels: u32,
  slab_channels: u32,
  frames: u32,
  input_groups: u32,
  output_groups: u32,
  reserved_0: u32,
  reserved_1: u32,
  reserved_2: u32,
  reserved_3: u32,
  reserved_4: u32,
  reserved_5: u32,
  reserved_6: u32,
}

@group(0) @binding(0) var<storage, read_write> arena: array<f16>;
@group(0) @binding(1) var<storage, read> weights: array<vec4<f16>>;
@group(0) @binding(2) var<storage, read> biases: array<vec4<f16>>;
@group(0) @binding(3) var<storage, read> affine: array<vec4<f32>>;
@group(0) @binding(4) var<uniform> parameters: Parameters;

struct OutputPair {
  first: vec4<f32>,
  second: vec4<f32>,
}

var<workgroup> mean_reduction: array<OutputPair, 128>;

@compute @workgroup_size(128)
fn main(
  @builtin(local_invocation_id) local_id: vec3<u32>,
  @builtin(workgroup_id) workgroup_id: vec3<u32>,
) {
  let first_output_group = workgroup_id.x * 2u;
  let second_output_group = first_output_group + 1u;
  let batch = workgroup_id.y;
  let frame = local_id.x;
  var first_rounded = vec4<f16>(f16(0.0));
  var second_rounded = vec4<f16>(f16(0.0));
  if (frame < parameters.frames && batch < parameters.batch_size) {
    var first_accumulators = vec4<f32>(biases[first_output_group]);
    var second_accumulators = vec4<f32>(biases[second_output_group]);
    let batch_channel_base = batch * parameters.slab_channels;
    for (var input_group = 0u; input_group < parameters.input_groups; input_group += 1u) {
      let channel_base = input_group * 4u;
      let slab_index =
        parameters.slab_offset +
        ((batch_channel_base + channel_base) * parameters.frames + frame);
      let scale = affine[input_group * 2u];
      let shift = affine[input_group * 2u + 1u];
      let activated_0 = max(f16(f32(arena[slab_index]) * scale[0] + shift[0]), f16(0.0));
      let activated_1 = max(f16(f32(arena[slab_index + parameters.frames]) * scale[1] + shift[1]), f16(0.0));
      let activated_2 = max(f16(f32(arena[slab_index + 2u * parameters.frames]) * scale[2] + shift[2]), f16(0.0));
      let activated_3 = max(f16(f32(arena[slab_index + 3u * parameters.frames]) * scale[3] + shift[3]), f16(0.0));
      let first_weight_index =
        (first_output_group * parameters.input_groups + input_group) * 4u;
      let second_weight_index =
        (second_output_group * parameters.input_groups + input_group) * 4u;
      first_accumulators = fma(vec4<f32>(f32(activated_0)), vec4<f32>(weights[first_weight_index]), first_accumulators);
      first_accumulators = fma(vec4<f32>(f32(activated_1)), vec4<f32>(weights[first_weight_index + 1u]), first_accumulators);
      first_accumulators = fma(vec4<f32>(f32(activated_2)), vec4<f32>(weights[first_weight_index + 2u]), first_accumulators);
      first_accumulators = fma(vec4<f32>(f32(activated_3)), vec4<f32>(weights[first_weight_index + 3u]), first_accumulators);
      second_accumulators = fma(vec4<f32>(f32(activated_0)), vec4<f32>(weights[second_weight_index]), second_accumulators);
      second_accumulators = fma(vec4<f32>(f32(activated_1)), vec4<f32>(weights[second_weight_index + 1u]), second_accumulators);
      second_accumulators = fma(vec4<f32>(f32(activated_2)), vec4<f32>(weights[second_weight_index + 2u]), second_accumulators);
      second_accumulators = fma(vec4<f32>(f32(activated_3)), vec4<f32>(weights[second_weight_index + 3u]), second_accumulators);
    }
    first_rounded = max(vec4<f16>(first_accumulators), vec4<f16>(f16(0.0)));
    second_rounded = max(vec4<f16>(second_accumulators), vec4<f16>(f16(0.0)));
    let first_output_channel = first_output_group * 4u;
    let second_output_channel = second_output_group * 4u;
    for (var lane = 0u; lane < 4u; lane += 1u) {
      let first_scratch_index =
        parameters.scratch_offset +
        ((batch * 128u + first_output_channel + lane) * parameters.frames + frame);
      let second_scratch_index =
        parameters.scratch_offset +
        ((batch * 128u + second_output_channel + lane) * parameters.frames + frame);
      arena[first_scratch_index] = first_rounded[lane];
      arena[second_scratch_index] = second_rounded[lane];
    }
  }
  mean_reduction[local_id.x].first = vec4<f32>(first_rounded);
  mean_reduction[local_id.x].second = vec4<f32>(second_rounded);
  workgroupBarrier();

  var stride = 64u;
  loop {
    if (local_id.x < stride) {
      mean_reduction[local_id.x].first += mean_reduction[local_id.x + stride].first;
      mean_reduction[local_id.x].second += mean_reduction[local_id.x + stride].second;
    }
    workgroupBarrier();
    if (stride == 1u) { break; }
    stride /= 2u;
  }
  if (local_id.x == 0u) {
    let first_mean = vec4<f16>(mean_reduction[0].first / f32(parameters.frames));
    let second_mean = vec4<f16>(mean_reduction[0].second / f32(parameters.frames));
    let first_doubled = vec4<f16>(first_mean * vec4<f16>(f16(2.0)));
    let second_doubled = vec4<f16>(second_mean * vec4<f16>(f16(2.0)));
    let first_output_channel = first_output_group * 4u;
    let second_output_channel = second_output_group * 4u;
    for (var lane = 0u; lane < 4u; lane += 1u) {
      let first_mean_index =
        parameters.doubled_mean_offset + batch * 128u + first_output_channel + lane;
      let second_mean_index =
        parameters.doubled_mean_offset + batch * 128u + second_output_channel + lane;
      arena[first_mean_index] = first_doubled[lane];
      arena[second_mean_index] = second_doubled[lane];
    }
  }
}
`,ns=`
enable f16;

struct Parameters {
  slab_offset: u32,
  scratch_offset: u32,
  doubled_mean_offset: u32,
  batch_size: u32,
  input_channels: u32,
  slab_channels: u32,
  frames: u32,
  input_groups: u32,
  output_groups: u32,
  reserved_0: u32,
  reserved_1: u32,
  reserved_2: u32,
  reserved_3: u32,
  reserved_4: u32,
  reserved_5: u32,
  reserved_6: u32,
}

@group(0) @binding(0) var<storage, read_write> arena: array<f16>;
@group(0) @binding(1) var<storage, read> weights: array<vec4<f16>>;
@group(0) @binding(2) var<storage, read> biases: array<vec4<f16>>;
@group(0) @binding(3) var<storage, read> affine: array<vec4<f32>>;
@group(0) @binding(4) var<uniform> parameters: Parameters;

struct OutputQuad {
  first: vec4<f32>,
  second: vec4<f32>,
  third: vec4<f32>,
  fourth: vec4<f32>,
}

var<workgroup> mean_reduction: array<OutputQuad, 128>;

@compute @workgroup_size(128)
fn main(
  @builtin(local_invocation_id) local_id: vec3<u32>,
  @builtin(workgroup_id) workgroup_id: vec3<u32>,
) {
  let first_output_group = workgroup_id.x * 4u;
  let second_output_group = first_output_group + 1u;
  let third_output_group = first_output_group + 2u;
  let fourth_output_group = first_output_group + 3u;
  let batch = workgroup_id.y;
  let frame = local_id.x;
  var first_rounded = vec4<f16>(f16(0.0));
  var second_rounded = vec4<f16>(f16(0.0));
  var third_rounded = vec4<f16>(f16(0.0));
  var fourth_rounded = vec4<f16>(f16(0.0));
  if (frame < parameters.frames && batch < parameters.batch_size) {
    var first_accumulators = vec4<f32>(biases[first_output_group]);
    var second_accumulators = vec4<f32>(biases[second_output_group]);
    var third_accumulators = vec4<f32>(biases[third_output_group]);
    var fourth_accumulators = vec4<f32>(biases[fourth_output_group]);
    let batch_channel_base = batch * parameters.slab_channels;
    for (var input_group = 0u; input_group < parameters.input_groups; input_group += 1u) {
      let channel_base = input_group * 4u;
      let slab_index =
        parameters.slab_offset +
        ((batch_channel_base + channel_base) * parameters.frames + frame);
      let scale = affine[input_group * 2u];
      let shift = affine[input_group * 2u + 1u];
      let activated_0 = max(f16(f32(arena[slab_index]) * scale[0] + shift[0]), f16(0.0));
      let activated_1 = max(f16(f32(arena[slab_index + parameters.frames]) * scale[1] + shift[1]), f16(0.0));
      let activated_2 = max(f16(f32(arena[slab_index + 2u * parameters.frames]) * scale[2] + shift[2]), f16(0.0));
      let activated_3 = max(f16(f32(arena[slab_index + 3u * parameters.frames]) * scale[3] + shift[3]), f16(0.0));
      let first_weight_index =
        (first_output_group * parameters.input_groups + input_group) * 4u;
      let second_weight_index =
        (second_output_group * parameters.input_groups + input_group) * 4u;
      let third_weight_index =
        (third_output_group * parameters.input_groups + input_group) * 4u;
      let fourth_weight_index =
        (fourth_output_group * parameters.input_groups + input_group) * 4u;
      first_accumulators = fma(vec4<f32>(f32(activated_0)), vec4<f32>(weights[first_weight_index]), first_accumulators);
      first_accumulators = fma(vec4<f32>(f32(activated_1)), vec4<f32>(weights[first_weight_index + 1u]), first_accumulators);
      first_accumulators = fma(vec4<f32>(f32(activated_2)), vec4<f32>(weights[first_weight_index + 2u]), first_accumulators);
      first_accumulators = fma(vec4<f32>(f32(activated_3)), vec4<f32>(weights[first_weight_index + 3u]), first_accumulators);
      second_accumulators = fma(vec4<f32>(f32(activated_0)), vec4<f32>(weights[second_weight_index]), second_accumulators);
      second_accumulators = fma(vec4<f32>(f32(activated_1)), vec4<f32>(weights[second_weight_index + 1u]), second_accumulators);
      second_accumulators = fma(vec4<f32>(f32(activated_2)), vec4<f32>(weights[second_weight_index + 2u]), second_accumulators);
      second_accumulators = fma(vec4<f32>(f32(activated_3)), vec4<f32>(weights[second_weight_index + 3u]), second_accumulators);
      third_accumulators = fma(vec4<f32>(f32(activated_0)), vec4<f32>(weights[third_weight_index]), third_accumulators);
      third_accumulators = fma(vec4<f32>(f32(activated_1)), vec4<f32>(weights[third_weight_index + 1u]), third_accumulators);
      third_accumulators = fma(vec4<f32>(f32(activated_2)), vec4<f32>(weights[third_weight_index + 2u]), third_accumulators);
      third_accumulators = fma(vec4<f32>(f32(activated_3)), vec4<f32>(weights[third_weight_index + 3u]), third_accumulators);
      fourth_accumulators = fma(vec4<f32>(f32(activated_0)), vec4<f32>(weights[fourth_weight_index]), fourth_accumulators);
      fourth_accumulators = fma(vec4<f32>(f32(activated_1)), vec4<f32>(weights[fourth_weight_index + 1u]), fourth_accumulators);
      fourth_accumulators = fma(vec4<f32>(f32(activated_2)), vec4<f32>(weights[fourth_weight_index + 2u]), fourth_accumulators);
      fourth_accumulators = fma(vec4<f32>(f32(activated_3)), vec4<f32>(weights[fourth_weight_index + 3u]), fourth_accumulators);
    }
    first_rounded = max(vec4<f16>(first_accumulators), vec4<f16>(f16(0.0)));
    second_rounded = max(vec4<f16>(second_accumulators), vec4<f16>(f16(0.0)));
    third_rounded = max(vec4<f16>(third_accumulators), vec4<f16>(f16(0.0)));
    fourth_rounded = max(vec4<f16>(fourth_accumulators), vec4<f16>(f16(0.0)));
    let first_output_channel = first_output_group * 4u;
    let second_output_channel = second_output_group * 4u;
    let third_output_channel = third_output_group * 4u;
    let fourth_output_channel = fourth_output_group * 4u;
    for (var lane = 0u; lane < 4u; lane += 1u) {
      let first_scratch_index =
        parameters.scratch_offset +
        ((batch * 128u + first_output_channel + lane) * parameters.frames + frame);
      let second_scratch_index =
        parameters.scratch_offset +
        ((batch * 128u + second_output_channel + lane) * parameters.frames + frame);
      let third_scratch_index =
        parameters.scratch_offset +
        ((batch * 128u + third_output_channel + lane) * parameters.frames + frame);
      let fourth_scratch_index =
        parameters.scratch_offset +
        ((batch * 128u + fourth_output_channel + lane) * parameters.frames + frame);
      arena[first_scratch_index] = first_rounded[lane];
      arena[second_scratch_index] = second_rounded[lane];
      arena[third_scratch_index] = third_rounded[lane];
      arena[fourth_scratch_index] = fourth_rounded[lane];
    }
  }
  mean_reduction[local_id.x].first = vec4<f32>(first_rounded);
  mean_reduction[local_id.x].second = vec4<f32>(second_rounded);
  mean_reduction[local_id.x].third = vec4<f32>(third_rounded);
  mean_reduction[local_id.x].fourth = vec4<f32>(fourth_rounded);
  workgroupBarrier();

  var stride = 64u;
  loop {
    if (local_id.x < stride) {
      mean_reduction[local_id.x].first += mean_reduction[local_id.x + stride].first;
      mean_reduction[local_id.x].second += mean_reduction[local_id.x + stride].second;
      mean_reduction[local_id.x].third += mean_reduction[local_id.x + stride].third;
      mean_reduction[local_id.x].fourth += mean_reduction[local_id.x + stride].fourth;
    }
    workgroupBarrier();
    if (stride == 1u) { break; }
    stride /= 2u;
  }
  if (local_id.x == 0u) {
    let first_mean = vec4<f16>(mean_reduction[0].first / f32(parameters.frames));
    let second_mean = vec4<f16>(mean_reduction[0].second / f32(parameters.frames));
    let third_mean = vec4<f16>(mean_reduction[0].third / f32(parameters.frames));
    let fourth_mean = vec4<f16>(mean_reduction[0].fourth / f32(parameters.frames));
    let first_doubled = vec4<f16>(first_mean * vec4<f16>(f16(2.0)));
    let second_doubled = vec4<f16>(second_mean * vec4<f16>(f16(2.0)));
    let third_doubled = vec4<f16>(third_mean * vec4<f16>(f16(2.0)));
    let fourth_doubled = vec4<f16>(fourth_mean * vec4<f16>(f16(2.0)));
    let first_output_channel = first_output_group * 4u;
    let second_output_channel = second_output_group * 4u;
    let third_output_channel = third_output_group * 4u;
    let fourth_output_channel = fourth_output_group * 4u;
    for (var lane = 0u; lane < 4u; lane += 1u) {
      let first_mean_index = parameters.doubled_mean_offset + batch * 128u + first_output_channel + lane;
      let second_mean_index = parameters.doubled_mean_offset + batch * 128u + second_output_channel + lane;
      let third_mean_index = parameters.doubled_mean_offset + batch * 128u + third_output_channel + lane;
      let fourth_mean_index = parameters.doubled_mean_offset + batch * 128u + fourth_output_channel + lane;
      arena[first_mean_index] = first_doubled[lane];
      arena[second_mean_index] = second_doubled[lane];
      arena[third_mean_index] = third_doubled[lane];
      arena[fourth_mean_index] = fourth_doubled[lane];
    }
  }
}
`;function Iu(a){if(a==="float32")return ns;if(a!=="float16")throw new Error("Direct tile-4 supports only FP16 or FP32 accumulation");const e=`    var first_accumulators = vec4<f32>(biases[first_output_group]);
    var second_accumulators = vec4<f32>(biases[second_output_group]);
    var third_accumulators = vec4<f32>(biases[third_output_group]);
    var fourth_accumulators = vec4<f32>(biases[fourth_output_group]);`,t=`      first_accumulators = fma(vec4<f32>(f32(activated_0)), vec4<f32>(weights[first_weight_index]), first_accumulators);
      first_accumulators = fma(vec4<f32>(f32(activated_1)), vec4<f32>(weights[first_weight_index + 1u]), first_accumulators);
      first_accumulators = fma(vec4<f32>(f32(activated_2)), vec4<f32>(weights[first_weight_index + 2u]), first_accumulators);
      first_accumulators = fma(vec4<f32>(f32(activated_3)), vec4<f32>(weights[first_weight_index + 3u]), first_accumulators);
      second_accumulators = fma(vec4<f32>(f32(activated_0)), vec4<f32>(weights[second_weight_index]), second_accumulators);
      second_accumulators = fma(vec4<f32>(f32(activated_1)), vec4<f32>(weights[second_weight_index + 1u]), second_accumulators);
      second_accumulators = fma(vec4<f32>(f32(activated_2)), vec4<f32>(weights[second_weight_index + 2u]), second_accumulators);
      second_accumulators = fma(vec4<f32>(f32(activated_3)), vec4<f32>(weights[second_weight_index + 3u]), second_accumulators);
      third_accumulators = fma(vec4<f32>(f32(activated_0)), vec4<f32>(weights[third_weight_index]), third_accumulators);
      third_accumulators = fma(vec4<f32>(f32(activated_1)), vec4<f32>(weights[third_weight_index + 1u]), third_accumulators);
      third_accumulators = fma(vec4<f32>(f32(activated_2)), vec4<f32>(weights[third_weight_index + 2u]), third_accumulators);
      third_accumulators = fma(vec4<f32>(f32(activated_3)), vec4<f32>(weights[third_weight_index + 3u]), third_accumulators);
      fourth_accumulators = fma(vec4<f32>(f32(activated_0)), vec4<f32>(weights[fourth_weight_index]), fourth_accumulators);
      fourth_accumulators = fma(vec4<f32>(f32(activated_1)), vec4<f32>(weights[fourth_weight_index + 1u]), fourth_accumulators);
      fourth_accumulators = fma(vec4<f32>(f32(activated_2)), vec4<f32>(weights[fourth_weight_index + 2u]), fourth_accumulators);
      fourth_accumulators = fma(vec4<f32>(f32(activated_3)), vec4<f32>(weights[fourth_weight_index + 3u]), fourth_accumulators);`,r=`    first_rounded = max(vec4<f16>(first_accumulators), vec4<f16>(f16(0.0)));
    second_rounded = max(vec4<f16>(second_accumulators), vec4<f16>(f16(0.0)));
    third_rounded = max(vec4<f16>(third_accumulators), vec4<f16>(f16(0.0)));
    fourth_rounded = max(vec4<f16>(fourth_accumulators), vec4<f16>(f16(0.0)));`,n=t.replaceAll(/vec4<f32>\(f32\((activated_[0-3])\)\)/g,"vec4<f16>($1)").replaceAll(/vec4<f32>\((weights\[[^\n]+?\])\)/g,"$1");return ns.replace(e,`    var first_accumulators = biases[first_output_group];
    var second_accumulators = biases[second_output_group];
    var third_accumulators = biases[third_output_group];
    var fourth_accumulators = biases[fourth_output_group];`).replace(t,n).replace(r,`    first_rounded = max(first_accumulators, vec4<f16>(f16(0.0)));
    second_rounded = max(second_accumulators, vec4<f16>(f16(0.0)));
    third_rounded = max(third_accumulators, vec4<f16>(f16(0.0)));
    fourth_rounded = max(fourth_accumulators, vec4<f16>(f16(0.0)));`)}const Uu=`
enable f16;

struct Parameters {
  slab_offset: u32,
  scratch_offset: u32,
  doubled_mean_offset: u32,
  batch_size: u32,
  input_channels: u32,
  slab_channels: u32,
  frames: u32,
  input_groups: u32,
  output_groups: u32,
  reserved_0: u32,
  reserved_1: u32,
  reserved_2: u32,
  reserved_3: u32,
  reserved_4: u32,
  reserved_5: u32,
  reserved_6: u32,
}

@group(0) @binding(0) var<storage, read_write> arena: array<f16>;
@group(0) @binding(1) var<storage, read> weights: array<vec4<f16>>;
@group(0) @binding(2) var<storage, read> biases: array<vec4<f16>>;
@group(0) @binding(3) var<storage, read> affine: array<vec4<f32>>;
@group(0) @binding(4) var<uniform> parameters: Parameters;

struct OutputPair {
  first: vec4<f32>,
  second: vec4<f32>,
}

var<workgroup> weight_cache: array<vec4<f16>, 1984>;
var<workgroup> mean_reduction: array<OutputPair, 128>;

@compute @workgroup_size(128)
fn main(
  @builtin(local_invocation_id) local_id: vec3<u32>,
  @builtin(workgroup_id) workgroup_id: vec3<u32>,
) {
  let first_output_group = workgroup_id.x * 2u;
  let second_output_group = first_output_group + 1u;
  let batch = workgroup_id.y;
  var cache_index = local_id.x;
  let cached_vectors = parameters.input_channels * 2u;
  while (cache_index < cached_vectors) {
    let tile_index = cache_index / parameters.input_channels;
    let input_channel = cache_index - tile_index * parameters.input_channels;
    let input_group = input_channel / 4u;
    let input_lane = input_channel & 3u;
    let output_group = first_output_group + tile_index;
    let packed_index =
      (output_group * parameters.input_groups + input_group) * 4u + input_lane;
    weight_cache[cache_index] = weights[packed_index];
    cache_index += 128u;
  }
  workgroupBarrier();

  let frame = local_id.x;
  var first_rounded = vec4<f16>(f16(0.0));
  var second_rounded = vec4<f16>(f16(0.0));
  if (frame < parameters.frames && batch < parameters.batch_size) {
    __ACCUMULATOR_DECLARATION__
    for (var input_channel = 0u; input_channel < parameters.input_channels; input_channel += 1u) {
      let slab_index =
        parameters.slab_offset +
        ((batch * parameters.slab_channels + input_channel) * parameters.frames + frame);
      let input_group = input_channel / 4u;
      let input_lane = input_channel & 3u;
      let scale = affine[input_group * 2u][input_lane];
      let shift = affine[input_group * 2u + 1u][input_lane];
      let activated = max(f16(f32(arena[slab_index]) * scale + shift), f16(0.0));
      __ACCUMULATION_STEP__
    }
    __ACCUMULATOR_FINALIZE__
    let first_output_channel = first_output_group * 4u;
    let second_output_channel = second_output_group * 4u;
    for (var lane = 0u; lane < 4u; lane += 1u) {
      let first_scratch_index =
        parameters.scratch_offset +
        ((batch * 128u + first_output_channel + lane) * parameters.frames + frame);
      let second_scratch_index =
        parameters.scratch_offset +
        ((batch * 128u + second_output_channel + lane) * parameters.frames + frame);
      arena[first_scratch_index] = first_rounded[lane];
      arena[second_scratch_index] = second_rounded[lane];
    }
  }
  mean_reduction[local_id.x].first = vec4<f32>(first_rounded);
  mean_reduction[local_id.x].second = vec4<f32>(second_rounded);
  workgroupBarrier();

  var stride = 64u;
  loop {
    if (local_id.x < stride) {
      mean_reduction[local_id.x].first += mean_reduction[local_id.x + stride].first;
      mean_reduction[local_id.x].second += mean_reduction[local_id.x + stride].second;
    }
    workgroupBarrier();
    if (stride == 1u) { break; }
    stride /= 2u;
  }
  if (local_id.x == 0u) {
    let first_mean = vec4<f16>(mean_reduction[0].first / f32(parameters.frames));
    let second_mean = vec4<f16>(mean_reduction[0].second / f32(parameters.frames));
    let first_doubled = vec4<f16>(first_mean * vec4<f16>(f16(2.0)));
    let second_doubled = vec4<f16>(second_mean * vec4<f16>(f16(2.0)));
    let first_output_channel = first_output_group * 4u;
    let second_output_channel = second_output_group * 4u;
    for (var lane = 0u; lane < 4u; lane += 1u) {
      let first_mean_index =
        parameters.doubled_mean_offset + batch * 128u + first_output_channel + lane;
      let second_mean_index =
        parameters.doubled_mean_offset + batch * 128u + second_output_channel + lane;
      arena[first_mean_index] = first_doubled[lane];
      arena[second_mean_index] = second_doubled[lane];
    }
  }
}
`;Ri("float32");function Ri(a){const e=Nu(a);return Uu.replace("__ACCUMULATOR_DECLARATION__",e.declaration).replace("__ACCUMULATION_STEP__",e.step).replace("__ACCUMULATOR_FINALIZE__",e.finalize)}function Nu(a){return a==="float32"?{declaration:`
    var first_accumulators = vec4<f32>(biases[first_output_group]);
    var second_accumulators = vec4<f32>(biases[second_output_group]);`,step:`
      first_accumulators = fma(
        vec4<f32>(f32(activated)),
        vec4<f32>(weight_cache[input_channel]),
        first_accumulators,
      );
      second_accumulators = fma(
        vec4<f32>(f32(activated)),
        vec4<f32>(weight_cache[parameters.input_channels + input_channel]),
        second_accumulators,
      );`,finalize:`
    first_rounded = max(vec4<f16>(first_accumulators), vec4<f16>(f16(0.0)));
    second_rounded = max(vec4<f16>(second_accumulators), vec4<f16>(f16(0.0)));`}:a==="float16-chunk32"?{declaration:`
    var first_accumulators = vec4<f32>(biases[first_output_group]);
    var second_accumulators = vec4<f32>(biases[second_output_group]);
    var first_partial = vec4<f16>(f16(0.0));
    var second_partial = vec4<f16>(f16(0.0));`,step:`
      first_partial = fma(
        vec4<f16>(activated),
        weight_cache[input_channel],
        first_partial,
      );
      second_partial = fma(
        vec4<f16>(activated),
        weight_cache[parameters.input_channels + input_channel],
        second_partial,
      );
      if (((input_channel + 1u) % 32u) == 0u || input_channel + 1u == parameters.input_channels) {
        first_accumulators += vec4<f32>(first_partial);
        second_accumulators += vec4<f32>(second_partial);
        first_partial = vec4<f16>(f16(0.0));
        second_partial = vec4<f16>(f16(0.0));
      }`,finalize:`
    first_rounded = max(vec4<f16>(first_accumulators), vec4<f16>(f16(0.0)));
    second_rounded = max(vec4<f16>(second_accumulators), vec4<f16>(f16(0.0)));`}:{declaration:`
    var first_accumulators = biases[first_output_group];
    var second_accumulators = biases[second_output_group];`,step:`
      first_accumulators = fma(
        vec4<f16>(activated),
        weight_cache[input_channel],
        first_accumulators,
      );
      second_accumulators = fma(
        vec4<f16>(activated),
        weight_cache[parameters.input_channels + input_channel],
        second_accumulators,
      );`,finalize:`
    first_rounded = max(first_accumulators, vec4<f16>(f16(0.0)));
    second_rounded = max(second_accumulators, vec4<f16>(f16(0.0)));`}}const Fu=`
enable f16;

struct Parameters {
  scratch_offset: u32,
  doubled_mean_offset: u32,
  slab_offset: u32,
  batch_size: u32,
  slab_channels: u32,
  frames: u32,
  append_channel: u32,
  dilation: u32,
  reserved_0: u32,
  reserved_1: u32,
  reserved_2: u32,
  reserved_3: u32,
  reserved_4: u32,
  reserved_5: u32,
  reserved_6: u32,
  reserved_7: u32,
}

@group(0) @binding(0) var<storage, read_write> arena: array<f16>;
@group(0) @binding(1) var<storage, read> local_weights: array<vec4<f16>>;
@group(0) @binding(2) var<storage, read> local_biases: array<vec4<f16>>;
@group(0) @binding(3) var<storage, read> attention1_weights: array<vec4<f16>>;
@group(0) @binding(4) var<storage, read> attention1_biases: array<vec4<f16>>;
@group(0) @binding(5) var<storage, read> attention2_weights: array<vec4<f16>>;
@group(0) @binding(6) var<storage, read> attention2_biases: array<vec4<f16>>;
@group(0) @binding(7) var<uniform> parameters: Parameters;

var<workgroup> local_weight_cache: array<vec4<f16>, 384>;
var<workgroup> attention_hidden: array<f16, 64>;
var<workgroup> attention_gate: vec4<f16>;

@compute @workgroup_size(128)
fn main(
  @builtin(local_invocation_id) local_id: vec3<u32>,
  @builtin(workgroup_id) workgroup_id: vec3<u32>,
) {
  let output_group = workgroup_id.x;
  let batch = workgroup_id.y;
  var cache_index = local_id.x;
  while (cache_index < 384u) {
    let kernel_index = cache_index / 128u;
    let input_channel = cache_index - kernel_index * 128u;
    let input_group = input_channel / 4u;
    let input_lane = input_channel & 3u;
    let packed_index =
      ((kernel_index * 8u + output_group) * 32u + input_group) * 4u + input_lane;
    local_weight_cache[cache_index] = local_weights[packed_index];
    cache_index += 128u;
  }

  if (local_id.x < 64u) {
    let hidden_channel = local_id.x;
    let hidden_group = hidden_channel / 4u;
    let hidden_lane = hidden_channel & 3u;
    var accumulator = f32(attention1_biases[hidden_group][hidden_lane]);
    for (var input_channel = 0u; input_channel < 128u; input_channel += 1u) {
      let input_group = input_channel / 4u;
      let input_lane = input_channel & 3u;
      let packed_index = (hidden_group * 32u + input_group) * 4u + input_lane;
      let weight = f32(attention1_weights[packed_index][hidden_lane]);
      let mean = f32(arena[parameters.doubled_mean_offset + batch * 128u + input_channel]);
      accumulator = fma(mean, weight, accumulator);
    }
    attention_hidden[hidden_channel] = max(f16(accumulator), f16(0.0));
  }
  workgroupBarrier();

  if (local_id.x == 0u) {
    var logits = vec4<f32>(attention2_biases[output_group]);
    for (var hidden_channel = 0u; hidden_channel < 64u; hidden_channel += 1u) {
      let hidden_group = hidden_channel / 4u;
      let hidden_lane = hidden_channel & 3u;
      let packed_index = (output_group * 16u + hidden_group) * 4u + hidden_lane;
      logits = fma(
        vec4<f32>(f32(attention_hidden[hidden_channel])),
        vec4<f32>(attention2_weights[packed_index]),
        logits,
      );
    }
    let rounded_logits = vec4<f16>(logits);
    attention_gate = vec4<f16>(
      1.0 / (1.0 + exp(-vec4<f32>(rounded_logits)))
    );
  }
  workgroupBarrier();

  let frame = local_id.x;
  if (frame >= parameters.frames || batch >= parameters.batch_size) { return; }
  var local = vec4<f32>(local_biases[output_group]);
  for (var kernel_index = 0u; kernel_index < 3u; kernel_index += 1u) {
    let source_frame = i32(frame) + (i32(kernel_index) - 1) * i32(parameters.dilation);
    if (source_frame < 0 || source_frame >= i32(parameters.frames)) { continue; }
    for (var input_channel = 0u; input_channel < 128u; input_channel += 1u) {
      let scratch_index =
        parameters.scratch_offset +
        ((batch * 128u + input_channel) * parameters.frames + u32(source_frame));
      local = fma(
        vec4<f32>(f32(arena[scratch_index])),
        vec4<f32>(local_weight_cache[kernel_index * 128u + input_channel]),
        local,
      );
    }
  }
  let gated = vec4<f16>(vec4<f16>(local) * attention_gate);
  let output_channel_base = parameters.append_channel + output_group * 4u;
  for (var lane = 0u; lane < 4u; lane += 1u) {
    let slab_index =
      parameters.slab_offset +
      ((batch * parameters.slab_channels + output_channel_base + lane) * parameters.frames + frame);
    arena[slab_index] = gated[lane];
  }
}
`,Pa=96;function Fe(a,e,t,r){return{slice:a,channels:e,batchStride:t*r,channelStride:r,freq:1,frames:r}}const H=32,rn=8,Ii=H/rn*4,zu=H*4;function Ou(a,e){return new Set(a).has("subgroups")&&e?.subgroupMinSize===H&&e?.subgroupMaxSize===H}const Cr=3,Gu=`
enable subgroups;

@group(0) @binding(0) var<storage, read_write> result: array<vec4<u32>>;

@compute @workgroup_size(${H})
fn main(
  @builtin(workgroup_id) wg: vec3<u32>,
  @builtin(local_invocation_index) local_index: u32,
  @builtin(subgroup_invocation_id) lane: u32,
  @builtin(subgroup_size) subgroup_size: u32,
) {
  let base = wg.x * 64u + 1u;
  let value = base + lane;
  var seen = 0u;
${Array.from({length:H},(a,e)=>`  seen |= select(0u, ${2**e}u, subgroupBroadcast(value, ${e}u) == base + ${e}u);`).join(`
`)}
  result[wg.x * ${H}u + min(lane, ${H-1}u)] =
    vec4<u32>(subgroup_size, lane, seen, local_index + 1u);
}
`,ss=new WeakMap;function Ui(a){let e=ss.get(a);return e===void 0&&(e=Wu(a).catch(()=>!1),ss.set(a,e)),e}async function Wu(a){const e=a.adapterInfo;if(!a.features.has("shader-f16")||!Ou(a.features,e)||a.limits.maxComputeInvocationsPerWorkgroup<H)return!1;const r=Cr*H*16;a.pushErrorScope("validation");const n=a.createBuffer({label:"senko-campplus-subgroup-probe",size:r,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC}),s=a.createBuffer({label:"senko-campplus-subgroup-probe-readback",size:r,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});try{const i=await a.createComputePipelineAsync({label:"senko-campplus-subgroup-probe",layout:"auto",compute:{module:a.createShaderModule({label:"senko-campplus-subgroup-probe",code:Gu}),entryPoint:"main"}}),o=a.createCommandEncoder({label:"senko-campplus-subgroup-probe"}),u=o.beginComputePass();u.setPipeline(i),u.setBindGroup(0,a.createBindGroup({layout:i.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:n}}]})),u.dispatchWorkgroups(Cr),u.end(),o.copyBufferToBuffer(n,0,s,0,r),a.queue.submit([o.finish()]),await s.mapAsync(GPUMapMode.READ);const c=new Uint32Array(s.getMappedRange().slice(0));return s.unmap(),await a.popErrorScope()!==null?!1:qu(c)}catch{return await a.popErrorScope().catch(()=>null),!1}finally{n.destroy(),s.destroy()}}function qu(a){const e=Cr*H;if(a.length!==e*4)return!1;for(let t=0;t<e;t+=1)if(a[t*4]!==H||a[t*4+1]!==t%H||a[t*4+2]!==4294967295||a[t*4+3]===0)return!1;return!0}function Qu(a){if(a.accumulation!=="float16"||a.tapsY!==1||a.tapsT!==1||a.strideY!==1||a.strideT!==1||a.padY!==0||a.padT!==0||a.residual!=="none"||a.gate===!0)throw new RangeError("The subgroup-broadcast kernel supports FP16 1x1 convolutions without a residual or gate")}function Hu(a){Qu(a);const e=rn,t=H/e,r=o=>{const u=`arena[x + ${o}u * p.in_channel_stride]`;return a.inputBatchNormRelu?`max(f16(f32(${u}) * affine[g][${o}] + affine[g + 1u][${o}]), 0.0h)`:u},n=Array.from({length:e},(o,u)=>`  var acc_${u} = biases[min(channel_vector, out_vectors - 1u)];`),s=[];for(let o=0;o<t;o+=1){for(let u=0;u<e;u+=1)s.push(`    let a_${o}_${u} = bitcast<vec4<f16>>(subgroupBroadcast(packed, ${o*e+u}u));`);for(let u=0;u<4;u+=1){s.push(`    {
      let w = weights[weight_base + (c_base + ${o*4+u}u) * out_vectors + weight_vector];`);for(let c=0;c<e;c+=1)s.push(`      acc_${c} = fma(vec4<f16>(a_${o}_${c}[${u}]), w, acc_${c});`);s.push("    }")}}const i=Array.from({length:e},(o,u)=>`  {
    let row = row_base + ${u}u;
    if (row < p.rows && channel_vector < out_vectors) {
      let b = row / p.rows_per_batch;
      let t = row - b * p.rows_per_batch;
      var value = acc_${u};
      ${a.outputRelu?"value = max(value, vec4<f16>(0.0h));":""}
      let index =
        p.out_offset + b * p.out_batch_stride + t + channel_vector * 4u * p.out_channel_stride;
      arena[index] = value.x;
      arena[index + p.out_channel_stride] = value.y;
      arena[index + 2u * p.out_channel_stride] = value.z;
      arena[index + 3u * p.out_channel_stride] = value.w;
    }
  }`);return`enable f16;
enable subgroups;

${nn}

@group(0) @binding(0) var<storage, read_write> arena: array<f16>;
@group(0) @binding(1) var<storage, read> weights: array<vec4<f16>>;
@group(0) @binding(2) var<storage, read> biases: array<vec4<f16>>;
@group(0) @binding(3) var<storage, read> affine: array<vec4<f32>>;
@group(0) @binding(4) var<uniform> p: Parameters;

@compute @workgroup_size(${H})
fn main(
  @builtin(workgroup_id) wg: vec3<u32>,
  @builtin(subgroup_invocation_id) lane: u32,
  @builtin(subgroup_size) subgroup_size: u32,
) {
  // supportsSubgroupBroadcast proved this layout before the kernel was chosen.
  if (subgroup_size != ${H}u) { return; }
  let row_base = wg.x * ${e}u;
  let out_vectors = p.out_channels / 4u;
  let channel_vector = wg.y * ${H}u + lane;
  let weight_vector = min(channel_vector, out_vectors - 1u);
  // The repacked weights are [tap][input][output] FP16 in 16-byte packs.
  let weight_base = p.weight_offset * 2u;
  let my_chunk = lane / ${e}u;
  let my_row = row_base + (lane - my_chunk * ${e}u);
  let my_valid = my_row < p.rows;
  let my_b = select(0u, my_row / p.rows_per_batch, my_valid);
  let my_t = select(0u, my_row - my_b * p.rows_per_batch, my_valid);
  let my_x = p.in_offset + my_b * p.in_batch_stride + my_t;
${n.join(`
`)}
  for (var c_base = 0u; c_base < p.in_channels; c_base += ${Ii}u) {
    var local = vec4<f16>(0.0h);
    if (my_valid) {
      let c = c_base + my_chunk * 4u;
      let x = my_x + c * p.in_channel_stride;
      let g = (c / 4u) * 2u;
      local = vec4<f16>(${r(0)}, ${r(1)}, ${r(2)}, ${r(3)});
    }
    let packed = bitcast<vec2<u32>>(local);
${s.join(`
`)}
  }
${i.join(`
`)}
}
`}const xr=32;function ju(a){if(a.tapsT!==3||a.strideT!==1||a.dilationT!==1||a.padT!==1||a.inputBatchNormRelu||a.gate===!0||a.channelsPerSubgroup%8!==0||!Number.isInteger(a.rowsPerLane)||a.rowsPerLane<1||a.rowsPerLane*a.channelsPerSubgroup>64)throw new RangeError("The strip kernel supports convolutions with three unit-stride time taps and at most 64 accumulators per lane")}function Yu(a){ju(a);const e=a.rowsPerLane,t=a.channelsPerSubgroup/8,r=a.residual==="learned",n=a.accumulation==="float16",s=n?"vec4<f16>":"vec4<f32>",i=p=>n?p:`vec4<f32>(${p})`,o=p=>n?`vec4<f16>(${p})`:`vec4<f32>(f32(${p}))`,u=[];for(let p=0;p<e;p+=1)for(let h=0;h<t;h+=1)for(const g of[0,1])u.push(`  var acc_${p}_${h}_${g} = ${s}(biases[min(pack_base + ${h}u, p.out_packs - 1u) * 2u + ${g}u]);`);const c=Array.from({length:e+2},(p,h)=>`        let x_${h} = ${o(`select(
          0.0h,
          arena[xi + u32(clamp(t_first + ${h}, 0, i32(p.in_frames) - 1))],
          y_ok && t_first + ${h} >= 0 && t_first + ${h} < i32(p.in_frames),
        )`)};`),l=[];for(let p=0;p<3;p+=1)for(let h=0;h<t;h+=1){l.push(`        {
          let w = weights[weight_row + ${p}u * tap_stride + min(pack_base + ${h}u, p.out_packs - 1u)];
          let w0 = ${i("bitcast<vec4<f16>>(w.xy)")};
          let w1 = ${i("bitcast<vec4<f16>>(w.zw)")};`);for(let g=0;g<e;g+=1)l.push(`          acc_${g}_${h}_0 = fma(x_${g+p}, w0, acc_${g}_${h}_0);
          acc_${g}_${h}_1 = fma(x_${g+p}, w1, acc_${g}_${h}_1);`);l.push("        }")}const f=[];if(r){for(let p=0;p<e;p+=1)for(let h=0;h<t;h+=1)for(const g of[0,1])f.push(`  acc_${p}_${h}_${g} += ${s}(residual_biases[min(pack_base + ${h}u, p.out_packs - 1u) * 2u + ${g}u]);`);f.push(`  {
    let res_row = p.res_offset + b * p.res_batch_stride + y * ${a.residualStrideY}u * p.out_frames;
    for (var c = 0u; c < p.res_channels; c += 1u) {
      let ri = res_row + c * p.res_channel_stride;`);for(let p=0;p<e;p+=1)f.push(`      let r_${p} = ${o(`select(
        0.0h,
        arena[ri + min(t0 + ${p}u, p.out_frames - 1u)],
        strip_valid && t0 + ${p}u < p.out_frames,
      )`)};`);for(let p=0;p<t;p+=1){f.push(`      {
        let w = weights[p.res_weight_offset + c * p.out_packs + min(pack_base + ${p}u, p.out_packs - 1u)];
        let w0 = ${i("bitcast<vec4<f16>>(w.xy)")};
        let w1 = ${i("bitcast<vec4<f16>>(w.zw)")};`);for(let h=0;h<e;h+=1)f.push(`        acc_${h}_${p}_0 = fma(r_${h}, w0, acc_${h}_${p}_0);
        acc_${h}_${p}_1 = fma(r_${h}, w1, acc_${h}_${p}_1);`);f.push("      }")}f.push(`    }
  }`)}const d=[];for(let p=0;p<e;p+=1){d.push(`  if (strip_valid && t0 + ${p}u < p.out_frames) {
    let plane = y * p.out_frames + t0 + ${p}u;
    let out_base = p.out_offset + b * p.out_batch_stride + plane;
    let res_base = p.res_offset + b * p.res_batch_stride + plane;`);for(let h=0;h<t;h+=1)for(const g of[0,1]){const A=a.residual==="identity"?`
        value += vec4<f16>(
          arena[res_base + channel * p.res_channel_stride],
          arena[res_base + (channel + 1u) * p.res_channel_stride],
          arena[res_base + (channel + 2u) * p.res_channel_stride],
          arena[res_base + (channel + 3u) * p.res_channel_stride],
        );`:"";d.push(`    {
      let channel = (pack_base + ${h}u) * 8u + ${g*4}u;
      if (channel < p.out_channels) {
        var value = vec4<f16>(acc_${p}_${h}_${g});${A}
        ${a.outputRelu?"value = max(value, vec4<f16>(0.0h));":""}
        let index = out_base + channel * p.out_channel_stride;
        arena[index] = value.x;
        arena[index + p.out_channel_stride] = value.y;
        arena[index + 2u * p.out_channel_stride] = value.z;
        arena[index + 3u * p.out_channel_stride] = value.w;
      }
    }`)}d.push("  }")}return`enable f16;

${nn}

@group(0) @binding(0) var<storage, read_write> arena: array<f16>;
@group(0) @binding(1) var<storage, read> weights: array<vec4<u32>>;
@group(0) @binding(2) var<storage, read> biases: array<vec4<f16>>;
@group(0) @binding(4) var<uniform> p: Parameters;
@group(0) @binding(5) var<storage, read> residual_biases: array<vec4<f16>>;

@compute @workgroup_size(${xr})
fn main(
  @builtin(workgroup_id) wg: vec3<u32>,
  @builtin(local_invocation_index) lane: u32,
) {
  // p.rows counts strips, p.rows_per_batch strips per batch item and
  // p.reserved_1 strips per (batch, frequency) line.
  let strip = wg.x * ${xr}u + lane;
  let strip_valid = strip < p.rows;
  let b = select(0u, strip / p.rows_per_batch, strip_valid);
  let in_batch = select(0u, strip - b * p.rows_per_batch, strip_valid);
  let y = in_batch / p.reserved_1;
  let t0 = (in_batch - y * p.reserved_1) * ${e}u;
  let t_first = i32(t0) - 1;
  let pack_base = wg.y * ${t}u;
  let x_base = p.in_offset + b * p.in_batch_stride;
  let tap_stride = p.in_channels * p.out_packs;
${u.join(`
`)}
  for (var ky = 0u; ky < ${a.tapsY}u; ky += 1u) {
    let y_in = i32(y * ${a.strideY}u + ky) - ${a.padY};
    let y_ok = strip_valid && y_in >= 0 && y_in < i32(p.in_freq);
    let x_row = x_base + u32(clamp(y_in, 0, i32(p.in_freq) - 1)) * p.in_frames;
    for (var c = 0u; c < p.in_channels; c += 1u) {
      let xi = x_row + c * p.in_channel_stride;
      let weight_row = p.weight_offset + (ky * 3u * p.in_channels + c) * p.out_packs;
${c.join(`
`)}
${l.join(`
`)}
    }
  }
${f.join(`
`)}
${d.join(`
`)}
}
`}const nn=`struct Parameters {
  in_offset: u32,
  in_batch_stride: u32,
  in_channel_stride: u32,
  in_freq: u32,
  in_frames: u32,
  in_channels: u32,
  out_offset: u32,
  out_batch_stride: u32,
  out_channel_stride: u32,
  out_frames: u32,
  out_channels: u32,
  out_packs: u32,
  rows: u32,
  rows_per_batch: u32,
  weight_offset: u32,
  res_offset: u32,
  res_batch_stride: u32,
  res_channel_stride: u32,
  res_freq: u32,
  res_channels: u32,
  res_weight_offset: u32,
  gate_offset: u32,
  reserved_1: u32,
  reserved_2: u32,
}`,qe=32;function Vu(a){if(a.variant==="subgroup-broadcast")return Hu(a);if(a.variant==="strip")return Yu(a);const e=a.rowsPerLane,t=a.channelsPerSubgroup,r=a.subgroupsPerWorkgroup;if(![1,2,3,4].includes(e))throw new RangeError("rowsPerLane must be 1-4");if(t%8!==0||t<8||t>128)throw new RangeError("channelsPerSubgroup must be 8-128 in steps of 8");const n=r*32,s=t/8,i=r*t/8,o=qe*i,u=32*e,c=qe+8,l=qe/8;if(u*l%n!==0)throw new RangeError("rows x parts must divide evenly across the workgroup");const f=u*l/n,d=a.accumulation==="float16",p=d?"vec4<f16>":"vec4<f32>",h=a.residual==="learned",g=(y,E)=>{const v=[];for(let P=0;P<e;P+=1)for(let k=0;k<s;k+=1)v.push(`  var ${y}_${P}_${k}_0 = ${p}(${E}[min(pack_base + ${k}u, p.out_packs - 1u) * 2u]);`),v.push(`  var ${y}_${P}_${k}_1 = ${p}(${E}[min(pack_base + ${k}u, p.out_packs - 1u) * 2u + 1u]);`);return v.join(`
`)},A=[];for(let y=0;y<f;y+=1)A.push(`  let slot_item_${y} = local_index + ${y*n}u;
  let slot_row_${y} = slot_item_${y} / ${l}u;
  let slot_part_${y} = slot_item_${y} - slot_row_${y} * ${l}u;
  let slot_global_${y} = row_base + slot_row_${y};
  let slot_valid_${y} = slot_global_${y} < p.rows;
  let slot_b_${y} = select(0u, slot_global_${y} / p.rows_per_batch, slot_valid_${y});
  let slot_rem_${y} = slot_global_${y} - slot_b_${y} * p.rows_per_batch;
  let slot_y_${y} = slot_rem_${y} / p.out_frames;
  let slot_t_${y} = slot_rem_${y} - slot_y_${y} * p.out_frames;`);const m=y=>{const E=[];for(let v=0;v<f;v+=1){const P=S=>{const C=`arena[x + ${S}u * channel_stride]`;return y==="main"&&a.inputBatchNormRelu?`max(f16(f32(${C}) * affine[g + ${S>=4?2:0}u][${S&3}] + affine[g + ${S>=4?3:1}u][${S&3}]), 0.0h)`:C},k=y==="main"?`let y_in = i32(slot_y_${v} * ${a.strideY}u + ky) - ${a.padY};
        let t_in = i32(slot_t_${v} * ${a.strideT}u + kt * ${a.dilationT}u) - ${a.padT};
        let in_freq = p.in_freq;
        let in_frames = p.in_frames;
        let channel_stride = p.in_channel_stride;
        let base = p.in_offset + slot_b_${v} * p.in_batch_stride;`:`let y_in = i32(slot_y_${v} * ${a.residualStrideY}u);
        let t_in = i32(slot_t_${v});
        let in_freq = p.res_freq;
        let in_frames = p.out_frames;
        let channel_stride = p.res_channel_stride;
        let base = p.res_offset + slot_b_${v} * p.res_batch_stride;`;E.push(`      {
        ${k}
        var v0 = vec4<f16>(0.0h);
        var v1 = vec4<f16>(0.0h);
        if (slot_valid_${v} && y_in >= 0 && y_in < i32(in_freq) && t_in >= 0 && t_in < i32(in_frames)) {
          let c = c_base + slot_part_${v} * 8u;
          let x = base + c * channel_stride + u32(y_in) * in_frames + u32(t_in);
          let g = (c / 4u) * 2u;
          v0 = vec4<f16>(${P(0)}, ${P(1)}, ${P(2)}, ${P(3)});
          v1 = vec4<f16>(${P(4)}, ${P(5)}, ${P(6)}, ${P(7)});
        }
        tile_x[slot_row_${v} * ${c/8}u + slot_part_${v}] =
          vec4<u32>(bitcast<vec2<u32>>(v0), bitcast<vec2<u32>>(v1));
      }`)}return E.join(`
`)},_=(y,E)=>`      for (var i = local_index; i < ${o}u; i += ${n}u) {
        let k = i / ${i}u;
        let q = i - k * ${i}u;
        tile_w[i] = weights[${y} + (${E} + k) * p.out_packs + min(wg_pack_base + q, p.out_packs - 1u)];
      }`,w=y=>{const E=[];for(let v=0;v<e;v+=1)E.push(`        let x_pair_${v} = tile_x[(lane + ${v*32}u) * ${c/8}u + k4 / 8u];
        let a_${v} = bitcast<vec4<f16>>(select(x_pair_${v}.zw, x_pair_${v}.xy, (k4 & 4u) == 0u));`);for(let v=0;v<4;v+=1)for(let P=0;P<s;P+=1){E.push(`        {
          let w = tile_w[(k4 + ${v}u) * ${i}u + local_pack + ${P}u];
          let b0 = ${d?"bitcast<vec4<f16>>(w.xy)":"vec4<f32>(bitcast<vec4<f16>>(w.xy))"};
          let b1 = ${d?"bitcast<vec4<f16>>(w.zw)":"vec4<f32>(bitcast<vec4<f16>>(w.zw))"};`);for(let k=0;k<e;k+=1){const S=d?`vec4<f16>(a_${k}[${v}])`:`vec4<f32>(f32(a_${k}[${v}]))`;E.push(`          ${y}_${k}_${P}_0 = fma(${S}, b0, ${y}_${k}_${P}_0);`),E.push(`          ${y}_${k}_${P}_1 = fma(${S}, b1, ${y}_${k}_${P}_1);`)}E.push("        }")}return E.join(`
`)},b=[];for(let y=0;y<e;y+=1){b.push(`  {
    let row = row_base + ${y*32}u + lane;
    if (row < p.rows) {
      let b = row / p.rows_per_batch;
      let rem = row - b * p.rows_per_batch;
      let y = rem / p.out_frames;
      let t = rem - y * p.out_frames;
      let out_base = p.out_offset + b * p.out_batch_stride + y * p.out_frames + t;
      let res_base = p.res_offset + b * p.res_batch_stride + y * p.out_frames + t;`);for(let E=0;E<s;E+=1)for(const v of[0,1]){const P=`acc_${y}_${E}_${v}`,k=a.residual==="identity"?`
          for (var lane_index = 0u; lane_index < 4u; lane_index += 1u) {
            value[lane_index] = f16(value[lane_index] + arena[res_base + (channel + lane_index) * p.res_channel_stride]);
          }`:h?`
          value = vec4<f16>(value + vec4<f16>(short_${y}_${E}_${v}));`:"",S=a.gate?`
          {
            let g = p.gate_offset + b * p.out_channels + channel;
            value = value * vec4<f16>(arena[g], arena[g + 1u], arena[g + 2u], arena[g + 3u]);
          }`:"";b.push(`      {
        let channel = (pack_base + ${E}u) * 8u + ${v*4}u;
        if (channel < p.out_channels) {
          var value = vec4<f16>(${P});${k}${S}
          ${a.outputRelu?"value = max(value, vec4<f16>(0.0h));":""}
          let index = out_base + channel * p.out_channel_stride;
          arena[index] = value.x;
          arena[index + p.out_channel_stride] = value.y;
          arena[index + 2u * p.out_channel_stride] = value.z;
          arena[index + 3u * p.out_channel_stride] = value.w;
        }
      }`)}b.push(`    }
  }`)}return`enable f16;

${nn}

@group(0) @binding(0) var<storage, read_write> arena: array<f16>;
@group(0) @binding(1) var<storage, read> weights: array<vec4<u32>>;
@group(0) @binding(2) var<storage, read> biases: array<vec4<f16>>;
@group(0) @binding(3) var<storage, read> affine: array<vec4<f32>>;
@group(0) @binding(4) var<uniform> p: Parameters;
@group(0) @binding(5) var<storage, read> residual_biases: array<vec4<f16>>;

var<workgroup> tile_w: array<vec4<u32>, ${o}>;
var<workgroup> tile_x: array<vec4<u32>, ${u*c/8}>;

@compute @workgroup_size(${n})
fn main(
  @builtin(workgroup_id) wg: vec3<u32>,
  @builtin(local_invocation_index) local_index: u32,
) {
  // 32-lane groups share rows and split the output channels; every lane of
  // a group reads the same staged weights.
  let lane = local_index & 31u;
  let group = local_index >> 5u;
  let row_base = wg.x * ${u}u;
  let wg_pack_base = wg.y * ${i}u;
  let local_pack = group * ${s}u;
  let pack_base = wg_pack_base + local_pack;
${A.join(`
`)}
${g("acc","biases")}
  for (var ky = 0u; ky < ${a.tapsY}u; ky += 1u) {
    for (var kt = 0u; kt < ${a.tapsT}u; kt += 1u) {
      let tap = ky * ${a.tapsT}u + kt;
      for (var c_base = 0u; c_base < p.in_channels; c_base += ${qe}u) {
        workgroupBarrier();
${_("p.weight_offset","tap * p.in_channels + c_base")}
${m("main")}
        workgroupBarrier();
        for (var k4 = 0u; k4 < ${qe}u; k4 += 4u) {
${w("acc")}
        }
      }
    }
  }
${h?`${g("short","residual_biases")}
  for (var c_base = 0u; c_base < p.res_channels; c_base += ${qe}u) {
    workgroupBarrier();
${_("p.res_weight_offset","c_base")}
${m("shortcut")}
    workgroupBarrier();
    for (var k4 = 0u; k4 < ${qe}u; k4 += 4u) {
${w("short")}
    }
  }`:""}
${b.join(`
`)}
}
`}class sn{buffer;slices=new Map;constructor(e,t){this.buffer=e,this.slices=t}get byteLength(){return this.buffer.size}static async create(e,t,r){const n=new Map;let s=0;const i=[];for(const d of r){if(n.has(d.id))continue;const[p,h,...g]=d.logicalShape,A=g.reduce((_,w)=>_*w,1);if(d.layout!=="K_O4_I4_I_O"||p===void 0||h===void 0||p%8!==0||h%4!==0)throw new Error(`Unsupported conv-GEMM weight ${d.id}`);const m={packOffset:s,taps:A,inputChannels:h,outputChannels:p};n.set(d.id,m),i.push({section:d,slice:m}),s+=A*h*p/8}const o=e.createBuffer({label:"senko-campplus-conv-gemm-weights",size:Math.max(16,s*16),usage:GPUBufferUsage.STORAGE}),u=e.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}},{binding:1,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}},{binding:2,visibility:GPUShaderStage.COMPUTE,buffer:{type:"uniform"}}]}),c=await e.createComputePipelineAsync({label:"senko-campplus-conv-gemm-weight-repack",layout:e.createPipelineLayout({bindGroupLayouts:[u]}),compute:{module:e.createShaderModule({code:Ku}),entryPoint:"main"}}),l=e.createCommandEncoder({label:"senko-campplus-conv-gemm-repack"}),f=[];for(const{section:d,slice:p}of i){const h=e.createBuffer({size:16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});f.push(h),e.queue.writeBuffer(h,0,new Uint32Array([p.taps,p.inputChannels,p.outputChannels,p.packOffset*8]));const g=l.beginComputePass();g.setPipeline(c),g.setBindGroup(0,e.createBindGroup({layout:u,entries:[{binding:0,resource:{buffer:t,offset:d.byteOffset,size:d.byteLength}},{binding:1,resource:{buffer:o}},{binding:2,resource:{buffer:h}}]}));const A=p.taps*p.inputChannels*p.outputChannels;g.dispatchWorkgroups(Math.ceil(A/2/256)),g.end()}return e.queue.submit([l.finish()]),await e.queue.onSubmittedWorkDone(),f.forEach(d=>d.destroy()),new sn(o,n)}slice(e){const t=this.slices.get(e.id);if(t===void 0)throw new Error(`Conv-GEMM weight ${e.id} was not repacked`);return t}destroy(){this.buffer.destroy()}}const Ku=`
struct Parameters { taps: u32, input_channels: u32, output_channels: u32, offset: u32 }
@group(0) @binding(0) var<storage, read> source: array<u32>;
@group(0) @binding(1) var<storage, read_write> destination: array<u32>;
@group(0) @binding(2) var<uniform> p: Parameters;

fn source_half(tap: u32, input: u32, output: u32) -> u32 {
  let o4 = p.output_channels / 4u;
  let i4 = p.input_channels / 4u;
  let index = ((((tap * o4 + output / 4u) * i4 + input / 4u) * 4u + (input & 3u)) * 4u) + (output & 3u);
  let word = source[index / 2u];
  return select(word & 0xffffu, word >> 16u, (index & 1u) == 1u);
}

@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  let pair = id.x;
  let total = p.taps * p.input_channels * p.output_channels;
  if (pair * 2u >= total) { return; }
  let element = pair * 2u;
  let output = element % p.output_channels;
  let rest = element / p.output_channels;
  let input = rest % p.input_channels;
  let tap = rest / p.input_channels;
  let low = source_half(tap, input, output);
  let high = source_half(tap, input, output + 1u);
  destination[(p.offset + element) / 2u] = low | (high << 16u);
}
`;class Ni{constructor(e,t,r,n,s,i=Pa){this.label=e,this.pipeline=t,this.bindGroup=r,this.uniformBuffer=n,this.workgroups=s,this.gpuBufferBytes=i}label;pipeline;bindGroup;uniformBuffer;workgroups;gpuBufferBytes;destroyed=!1;encode(e,t){if(this.destroyed)throw new Error(`CAM++ dispatch ${this.label} has been destroyed`);const r=e.beginComputePass(t===void 0?{label:this.label}:{label:this.label,timestampWrites:t});r.setPipeline(this.pipeline),r.setBindGroup(0,this.bindGroup),r.dispatchWorkgroups(...this.workgroups),r.end()}record(e){if(this.destroyed)throw new Error(`CAM++ dispatch ${this.label} has been destroyed`);e.setPipeline(this.pipeline),e.setBindGroup(0,this.bindGroup),e.dispatchWorkgroups(...this.workgroups)}destroy(){this.destroyed||(this.destroyed=!0,this.uniformBuffer.destroy())}}function Xu(a){const e=`p${a.rowsPerLane}-c${a.channelsPerSubgroup}`;return a.variant==="subgroup-broadcast"?"senko-campplus-conv-gemm-subgroup-broadcast":a.variant==="strip"?`senko-campplus-conv-gemm-strip-${e}-${a.accumulation}`:`senko-campplus-conv-gemm-${e}-s${a.subgroupsPerWorkgroup}-${a.accumulation}`}class Ju{constructor(e,t,r,n){this.device=e,this.arena=t,this.packageWeights=r,this.weights=n,this.layout=e.createBindGroupLayout({label:"senko-campplus-conv-gemm-bindings",entries:[{binding:0,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}},{binding:1,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}},{binding:2,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}},{binding:3,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}},{binding:4,visibility:GPUShaderStage.COMPUTE,buffer:{type:"uniform",minBindingSize:Pa}},{binding:5,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}}]})}device;arena;packageWeights;weights;pipelines=new Map;ready=new Map;layout;async prepare(e){this.ready.set(JSON.stringify(e),await this.pipeline(e))}pipeline(e){const t=JSON.stringify(e);let r=this.pipelines.get(t);return r===void 0&&(r=(async()=>{const n=Vu(e),s=this.device.createShaderModule({label:"senko-campplus-conv-gemm",code:n}),o=(await s.getCompilationInfo()).messages.filter(u=>u.type==="error");if(o.length>0)throw new Error(`CAM++ conv-GEMM WGSL failed: ${o.map(u=>`${u.lineNum}:${u.message}`).join("; ")}`);return this.device.createComputePipelineAsync({label:Xu(e),layout:this.device.createPipelineLayout({bindGroupLayouts:[this.layout]}),compute:{module:s,entryPoint:"main"}})})(),this.pipelines.set(t,r)),r}createDispatch(e,t){const r=this.ready.get(JSON.stringify(e));if(r===void 0)throw new Error(`${t.label}: conv-GEMM kernel was not prepared`);const{input:n,output:s,weight:i}=t,o=e.variant==="subgroup-broadcast",u=e.variant==="strip";if(!(u?s.channels%8===0&&n.frames===s.frames:o?n.channels%Ii===0&&s.channels%4===0&&n.freq===1&&s.freq===1&&n.frames===s.frames:n.channels%qe===0&&s.channels%e.channelsPerSubgroup===0))throw new Error(`${t.label}: unsupported channel counts`);if(i.inputChannels!==n.channels||i.outputChannels!==s.channels||i.taps!==e.tapsY*e.tapsT)throw new Error(`${t.label}: weight shape does not match the convolution`);if(e.inputBatchNormRelu&&t.affine===void 0)throw new Error(`${t.label}: BatchNorm prologue needs an affine section`);const l=t.residual;if(e.residual!=="none"&&l===void 0)throw new Error(`${t.label}: residual tensor missing`);if(e.gate===!0&&t.gate===void 0)throw new Error(`${t.label}: gate tensor missing`);if(e.residual==="learned"&&(t.residualWeight===void 0||t.residualBias===void 0))throw new Error(`${t.label}: learned shortcut weights missing`);const f=s.freq*s.frames,d=t.batchSize*f,p=new Uint32Array([n.slice.byteOffset/2,n.batchStride,n.channelStride,n.freq,n.frames,n.channels,s.slice.byteOffset/2,s.batchStride,s.channelStride,s.frames,s.channels,s.channels/8,d,f,i.packOffset,l===void 0?0:l.slice.byteOffset/2,l?.batchStride??0,l?.channelStride??0,l?.freq??0,l?.channels??0,t.residualWeight?.packOffset??0,t.gate===void 0?0:t.gate.byteOffset/2,0,0]),h=Math.ceil(s.frames/e.rowsPerLane);u&&(p[12]=t.batchSize*s.freq*h,p[13]=s.freq*h,p[22]=h);const g=this.device.createBuffer({label:`${t.label}-parameters`,size:Pa,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});this.device.queue.writeBuffer(g,0,p);const A=this.device.createBindGroup({label:`${t.label}-bindings`,layout:this.layout,entries:[{binding:0,resource:{buffer:this.arena.buffer,size:this.arena.byteLength}},{binding:1,resource:{buffer:this.weights.buffer}},nt(2,this.packageWeights,t.bias),nt(3,this.packageWeights,t.affine??t.bias),{binding:4,resource:{buffer:g,size:Pa}},nt(5,this.packageWeights,t.residualBias??t.bias)]});return new Ni(t.label,r,A,g,u?[Math.ceil(t.batchSize*s.freq*h/xr),Math.ceil(s.channels/e.channelsPerSubgroup),1]:o?[Math.ceil(d/rn),Math.ceil(s.channels/zu),1]:[Math.ceil(d/(32*e.rowsPerLane)),Math.ceil(s.channels/(e.channelsPerSubgroup*e.subgroupsPerWorkgroup)),1])}}function nt(a,e,t){return{binding:a,resource:{buffer:e,offset:t.byteOffset,size:t.byteLength}}}function Zu(a){if(a<=64||a>128)throw new RangeError("CAM context supports 65-128 frames");const e=[];for(let r=0;r<64;r+=1){const n=r+64<a?`v(${r+64}u)`:"0.0";e.push(`    let n64_${r} = v(${r}u) + ${n};`)}let t=64;for(let r=32;r>=1;r/=2){for(let n=0;n<r;n+=1)e.push(`    let n${r}_${n} = n${t}_${n} + n${t}_${n+r};`);t=r}return`enable f16;

struct Parameters {
  scratch_offset: u32,
  gate_offset: u32,
  reserved_0: u32,
  reserved_1: u32,
}

@group(0) @binding(0) var<storage, read_write> arena: array<f16>;
@group(0) @binding(1) var<storage, read> attention1_weights: array<vec4<f16>>;
@group(0) @binding(2) var<storage, read> attention1_biases: array<vec4<f16>>;
@group(0) @binding(3) var<storage, read> attention2_weights: array<vec4<f16>>;
@group(0) @binding(4) var<storage, read> attention2_biases: array<vec4<f16>>;
@group(0) @binding(5) var<uniform> p: Parameters;

var<workgroup> doubled_mean: array<f16, 128>;
var<workgroup> hidden: array<f16, 64>;

var<private> row_base: u32;

fn v(frame: u32) -> f32 {
  return f32(arena[row_base + frame]);
}

@compute @workgroup_size(128)
fn main(
  @builtin(local_invocation_index) channel: u32,
  @builtin(workgroup_id) wg: vec3<u32>,
) {
  let batch = wg.x;
  row_base = p.scratch_offset + (batch * 128u + channel) * ${a}u;
  {
${e.join(`
`)}
    let mean = f16(n1_0 / f32(${a}u));
    doubled_mean[channel] = f16(mean * 2.0h);
  }
  workgroupBarrier();
  if (channel < 64u) {
    let hidden_group = channel / 4u;
    let hidden_lane = channel & 3u;
    var accumulator = f32(attention1_biases[hidden_group][hidden_lane]);
    for (var input = 0u; input < 128u; input += 1u) {
      let weight = f32(attention1_weights[(hidden_group * 32u + input / 4u) * 4u + (input & 3u)][hidden_lane]);
      accumulator = fma(f32(doubled_mean[input]), weight, accumulator);
    }
    hidden[channel] = max(f16(accumulator), 0.0h);
  }
  workgroupBarrier();
  if (channel < 8u) {
    var logits = vec4<f32>(attention2_biases[channel]);
    for (var h = 0u; h < 64u; h += 1u) {
      logits = fma(
        vec4<f32>(f32(hidden[h])),
        vec4<f32>(attention2_weights[(channel * 16u + h / 4u) * 4u + (h & 3u)]),
        logits,
      );
    }
    let rounded = vec4<f16>(logits);
    let gate = vec4<f16>(1.0 / (1.0 + exp(-vec4<f32>(rounded))));
    let index = p.gate_offset + batch * 32u + channel * 4u;
    arena[index] = gate.x;
    arena[index + 1u] = gate.y;
    arena[index + 2u] = gate.z;
    arena[index + 3u] = gate.w;
  }
}
`}class on{constructor(e,t,r,n,s){this.device=e,this.arena=t,this.packageWeights=r,this.pipeline=n,this.layout=s}device;arena;packageWeights;pipeline;layout;static async create(e,t,r,n){const s=f=>({binding:f,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}}),i=e.createBindGroupLayout({label:"senko-campplus-cam-context-bindings",entries:[{binding:0,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}},s(1),s(2),s(3),s(4),{binding:5,visibility:GPUShaderStage.COMPUTE,buffer:{type:"uniform",minBindingSize:16}}]}),o=e.createShaderModule({label:"senko-campplus-cam-context",code:Zu(n)}),c=(await o.getCompilationInfo()).messages.filter(f=>f.type==="error");if(c.length>0)throw new Error(`CAM++ context WGSL failed: ${c.map(f=>f.message).join("; ")}`);const l=await e.createComputePipelineAsync({label:"senko-campplus-cam-context",layout:e.createPipelineLayout({bindGroupLayouts:[i]}),compute:{module:o,entryPoint:"main"}});return new on(e,t,r,l,i)}createDispatch(e){const t=this.device.createBuffer({label:`${e.label}-parameters`,size:16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});this.device.queue.writeBuffer(t,0,new Uint32Array([e.scratch.byteOffset/2,e.gate.byteOffset/2,0,0]));const r=this.device.createBindGroup({label:`${e.label}-bindings`,layout:this.layout,entries:[{binding:0,resource:{buffer:this.arena.buffer,size:this.arena.byteLength}},nt(1,this.packageWeights,e.attention1Weight),nt(2,this.packageWeights,e.attention1Bias),nt(3,this.packageWeights,e.attention2Weight),nt(4,this.packageWeights,e.attention2Bias),{binding:5,resource:{buffer:t,size:16}}]});return new Ni(e.label,this.pipeline,r,t,[e.batchSize,1,1],16)}}const ec=128,Mr=1600,tc=Mr*8,ka=80,un="direct-tile8-wg96",ac={"cached-tile1-wg128":{outputTile:1,workgroupSize:ec,weightSource:"workgroup-cache",workgroupStorageBytes:tc},"direct-tile2-wg96":{outputTile:2,workgroupSize:96,weightSource:"direct",workgroupStorageBytes:0},"direct-tile4-wg96":{outputTile:4,workgroupSize:96,weightSource:"direct",workgroupStorageBytes:0},"direct-tile8-wg96":{outputTile:8,workgroupSize:96,weightSource:"direct",workgroupStorageBytes:0},"direct-tile4-wg128":{outputTile:4,workgroupSize:128,weightSource:"direct",workgroupStorageBytes:0}};function Fi(a){return ac[a]}function rc(a,e,t,r){const n=Fi(a);if(!Number.isSafeInteger(e)||e<=0||e%n.outputTile!==0)throw new RangeError(`Packed convolution output groups must be a positive multiple of tile ${n.outputTile}`);if(!Number.isSafeInteger(t)||t<=0)throw new RangeError("Packed convolution batch size must be a positive integer");if(!Number.isSafeInteger(r)||r<=0)throw new RangeError("Packed convolution output frames must be a positive integer");return[e/n.outputTile,t,$r(r,n.workgroupSize)]}class nc{constructor(e,t,r,n,s,i){this.label=e,this.output=t,this.pipeline=r,this.bindGroup=n,this.uniformBuffer=s,this.workgroups=i}label;output;pipeline;bindGroup;uniformBuffer;workgroups;gpuBufferBytes=ka;destroyed=!1;encode(e,t){if(this.destroyed)throw new Error(`CAM++ dispatch ${this.label} has been destroyed`);const r=t===void 0?{label:this.label}:{label:this.label,timestampWrites:t},n=e.beginComputePass(r);n.setPipeline(this.pipeline),n.setBindGroup(0,this.bindGroup),n.dispatchWorkgroups(...this.workgroups),n.end()}record(e){if(this.destroyed)throw new Error(`CAM++ dispatch ${this.label} has been destroyed`);e.setPipeline(this.pipeline),e.setBindGroup(0,this.bindGroup),e.dispatchWorkgroups(...this.workgroups)}destroy(){this.destroyed||(this.destroyed=!0,this.uniformBuffer.destroy())}}class cn{constructor(e,t,r,n,s,i,o){this.device=e,this.gpuPackage=t,this.arena=r,this.variant=n,this.configuration=s,this.pipeline=i,this.bindGroupLayout=o}device;gpuPackage;arena;variant;configuration;pipeline;bindGroupLayout;static async create(e,t,r,n=un){const s=Fi(n),i=te(t.metadata.contract.internalDtype);if(e.limits.maxComputeInvocationsPerWorkgroup<s.workgroupSize||e.limits.maxComputeWorkgroupSizeX<s.workgroupSize)throw new Error(`Raw CAM++ ${n} requires ${s.workgroupSize} compute invocations on workgroup X`);if(e.limits.maxComputeWorkgroupStorageSize<s.workgroupStorageBytes*(i/2))throw new Error(`Raw CAM++ ${n} requires ${s.workgroupStorageBytes*(i/2)} workgroup bytes`);const o=`senko-campplus-packed-bct-conv-${n}`,u=e.createShaderModule({label:o,code:Ye(s.weightSource==="workgroup-cache"?fc:lc(s.outputTile,s.workgroupSize),t.metadata.contract.internalDtype)}),l=(await u.getCompilationInfo()).messages.filter(p=>p.type==="error");if(l.length>0)throw new Error(`CAM++ packed convolution WGSL failed: ${l.map(p=>p.message).join("; ")}`);const f=e.createBindGroupLayout({label:`${o}-bindings`,entries:[{binding:0,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}},{binding:1,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}},{binding:2,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}},{binding:3,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}},{binding:4,visibility:GPUShaderStage.COMPUTE,buffer:{type:"uniform",minBindingSize:ka}}]}),d=await e.createComputePipelineAsync({label:o,layout:e.createPipelineLayout({bindGroupLayouts:[f]}),compute:{module:u,entryPoint:"main"}});return new cn(e,t,r,n,s,d,f)}createDispatch(e){const t=this.gpuPackage.section(e.convolution.weight),r=this.gpuPackage.section(e.convolution.bias);sc(t,r,e);const n=te(this.gpuPackage.metadata.contract.internalDtype);ic(e,t,this.arena.byteLength,n);const s=e.preactivationAffine===void 0?void 0:this.gpuPackage.section(e.preactivationAffine);s!==void 0&&oc(s,e.inputChannels);const i=t.logicalShape[0],o=$r(e.inputChannels,4),u=$r(i,4),c=cc(t.logicalShape.slice(2)),l=o*4,f=c*l;if(this.configuration.weightSource==="workgroup-cache"&&f>Mr)throw new Error(`${e.label} needs ${f} cached vec4 weights; maximum is ${Mr}`);if(u%this.configuration.outputTile!==0)throw new Error(`${e.label} output groups are not divisible by tile ${this.configuration.outputTile}`);const d=e.inputStorageChannels??e.inputChannels,p=e.outputStorageChannels??i,h=e.inputChannelOffset??0,g=e.outputChannelOffset??0,A=new Uint32Array([e.input.byteOffset/n,e.output.byteOffset/n,e.batchSize,e.inputChannels,i,e.inputFrames,e.outputFrames,c,e.stride,e.dilation,e.padLeft,o,u,l,s===void 0?0:1,e.outputRelu?1:0,d,p,h,g]),m=this.device.createBuffer({label:`${e.label}-parameters`,size:ka,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});this.device.queue.writeBuffer(m,0,A);try{const _=this.device.createBindGroup({label:`${e.label}-bindings`,layout:this.bindGroupLayout,entries:[{binding:0,resource:{buffer:this.arena.buffer,size:this.arena.byteLength}},{binding:1,resource:{buffer:this.gpuPackage.weightsBuffer,offset:t.byteOffset,size:t.byteLength}},{binding:2,resource:{buffer:this.gpuPackage.weightsBuffer,offset:r.byteOffset,size:r.byteLength}},{binding:3,resource:s===void 0?{buffer:this.gpuPackage.weightsBuffer,offset:0,size:256}:{buffer:this.gpuPackage.weightsBuffer,offset:s.byteOffset,size:s.byteLength}},{binding:4,resource:{buffer:m,size:ka}}]});return new nc(e.label,e.output,this.pipeline,_,m,rc(this.variant,u,e.batchSize,e.outputFrames))}catch(_){throw m.destroy(),_}}}function sc(a,e,t){if(a.kind!=="conv_weight"||a.layout!=="K_O4_I4_I_O")throw new Error(`${t.label} weight section is not a packed convolution`);if(e.kind!=="conv_bias"||e.layout!=="O4")throw new Error(`${t.label} bias section is not a packed convolution bias`);if(a.logicalShape[0]!==e.logicalShape[0]||a.logicalShape[1]!==t.inputChannels)throw new Error(`${t.label} channel contract does not match its packed sections`)}function ic(a,e,t,r){if([a.batchSize,a.inputChannels,a.inputFrames,a.outputFrames,a.stride,a.dilation].some(h=>!Number.isSafeInteger(h)||h<=0))throw new RangeError(`${a.label} has non-positive convolution dimensions`);if(!Number.isSafeInteger(a.padLeft)||!Number.isSafeInteger(a.padRight)||a.padLeft<0||a.padRight<0)throw new RangeError(`${a.label} has invalid padding`);if(e.logicalShape.length!==3)throw new Error(`${a.label} currently supports packed Conv1d weights only`);const s=e.logicalShape[2],i=Math.floor((a.inputFrames+a.padLeft+a.padRight-a.dilation*(s-1)-1)/a.stride)+1;if(a.outputFrames!==i)throw new Error(`${a.label} output frames ${a.outputFrames} != convolution result ${i}`);const o=e.logicalShape[0],u=a.inputStorageChannels??a.inputChannels,c=a.outputStorageChannels??o,l=a.inputChannelOffset??0,f=a.outputChannelOffset??0;if(!Number.isSafeInteger(u)||!Number.isSafeInteger(c)||!Number.isSafeInteger(l)||!Number.isSafeInteger(f)||l<0||f<0||l+a.inputChannels>u||f+o>c)throw new RangeError(`${a.label} has an invalid physical channel stride`);const d=a.batchSize*u*a.inputFrames*r,p=a.batchSize*c*a.outputFrames*r;if(is(a.input,d,t),is(a.output,p,t),uc(a.input,a.output))throw new Error(`${a.label} input and output ranges overlap within one dispatch`)}function oc(a,e){if(a.kind!=="batch_norm_affine"||a.layout!=="C4_SCALE_SHIFT"||a.logicalShape[0]!==e)throw new Error("CAM++ preactivation affine does not match convolution input channels")}function is(a,e,t){if(a.byteOffset<0||a.byteLength<e||a.byteOffset+a.byteLength>t||a.byteOffset%256!==0)throw new RangeError(`CAM++ arena slice ${a.label} does not fit its tensor`)}function uc(a,e){return a.byteOffset<e.byteOffset+e.byteLength&&e.byteOffset<a.byteOffset+a.byteLength}function $r(a,e){return Math.floor((a+e-1)/e)}function cc(a){return a.reduce((e,t)=>e*t,1)}function lc(a,e){if(![1,2,4,8].includes(a))throw new RangeError(`Unsupported packed convolution output tile ${a}`);if(e!==96&&e!==128)throw new RangeError(`Unsupported packed convolution workgroup size ${e}`);const t=Array.from({length:a},(i,o)=>`  var accumulator_${o} = vec4<f32>(biases[first_output_group + ${o}u]);`).join(`
`),r=Array.from({length:4},(i,o)=>{const u=Array.from({length:a},(c,l)=>`        let weight_index_${l}_${o} =
          (((kernel_index * parameters.output_groups + first_output_group + ${l}u) *
            parameters.input_groups + input_group) * 4u + ${o}u);
        accumulator_${l} = fma(
          vec4<f32>(input_value),
          vec4<f32>(weights[weight_index_${l}_${o}]),
          accumulator_${l},
        );`).join(`
`);return`      if (channel_base + ${o}u < parameters.input_channels) {
        let input_channel = channel_base + ${o}u;
        let input_index =
          parameters.input_offset +
          ((batch * parameters.input_storage_channels + parameters.input_channel_offset +
            input_channel) * parameters.input_frames + u32(source_frame));
        var input_value = f32(arena[input_index]);
        if (parameters.has_affine != 0u) {
          let scale = affine[input_group * 2u][${o}];
          let shift = affine[input_group * 2u + 1u][${o}];
          input_value = max(f32(f16(input_value * scale + shift)), 0.0);
        }
${u}
      }`}).join(`
`),n=Array.from({length:a},(i,o)=>`  var rounded_${o} = vec4<f16>(accumulator_${o});
  if (parameters.output_relu != 0u) {
    rounded_${o} = max(rounded_${o}, vec4<f16>(f16(0.0)));
  }`).join(`
`),s=Array.from({length:a},(i,o)=>`  let output_channel_base_${o} = (first_output_group + ${o}u) * 4u;
  for (var lane_${o} = 0u; lane_${o} < 4u; lane_${o} += 1u) {
    let output_channel = output_channel_base_${o} + lane_${o};
    if (output_channel < parameters.output_channels) {
      let output_index =
        parameters.output_offset +
        ((batch * parameters.output_storage_channels + parameters.output_channel_offset +
          output_channel) * parameters.output_frames + output_frame);
      arena[output_index] = rounded_${o}[lane_${o}];
    }
  }`).join(`
`);return`
enable f16;

struct Parameters {
  input_offset: u32,
  output_offset: u32,
  batch_size: u32,
  input_channels: u32,
  output_channels: u32,
  input_frames: u32,
  output_frames: u32,
  kernel_elements: u32,
  stride: u32,
  dilation: u32,
  pad_left: u32,
  input_groups: u32,
  output_groups: u32,
  padded_input_channels: u32,
  has_affine: u32,
  output_relu: u32,
  input_storage_channels: u32,
  output_storage_channels: u32,
  input_channel_offset: u32,
  output_channel_offset: u32,
}

@group(0) @binding(0) var<storage, read_write> arena: array<f16>;
@group(0) @binding(1) var<storage, read> weights: array<vec4<f16>>;
@group(0) @binding(2) var<storage, read> biases: array<vec4<f16>>;
@group(0) @binding(3) var<storage, read> affine: array<vec4<f32>>;
@group(0) @binding(4) var<uniform> parameters: Parameters;

@compute @workgroup_size(${e})
fn main(
  @builtin(local_invocation_id) local_id: vec3<u32>,
  @builtin(workgroup_id) workgroup_id: vec3<u32>,
) {
  let first_output_group = workgroup_id.x * ${a}u;
  let batch = workgroup_id.y;
  let output_frame = workgroup_id.z * ${e}u + local_id.x;
  if (output_frame >= parameters.output_frames || batch >= parameters.batch_size) {
    return;
  }

${t}
  for (var kernel_index = 0u; kernel_index < parameters.kernel_elements; kernel_index += 1u) {
    let source_frame =
      i32(output_frame * parameters.stride + kernel_index * parameters.dilation) -
      i32(parameters.pad_left);
    if (source_frame < 0 || source_frame >= i32(parameters.input_frames)) {
      continue;
    }
    for (var input_group = 0u; input_group < parameters.input_groups; input_group += 1u) {
      let channel_base = input_group * 4u;
${r}
    }
  }

${n}
${s}
}
`}const fc=`
enable f16;

struct Parameters {
  input_offset: u32,
  output_offset: u32,
  batch_size: u32,
  input_channels: u32,
  output_channels: u32,
  input_frames: u32,
  output_frames: u32,
  kernel_elements: u32,
  stride: u32,
  dilation: u32,
  pad_left: u32,
  input_groups: u32,
  output_groups: u32,
  padded_input_channels: u32,
  has_affine: u32,
  output_relu: u32,
  input_storage_channels: u32,
  output_storage_channels: u32,
  input_channel_offset: u32,
  output_channel_offset: u32,
}

@group(0) @binding(0) var<storage, read_write> arena: array<f16>;
@group(0) @binding(1) var<storage, read> weights: array<vec4<f16>>;
@group(0) @binding(2) var<storage, read> biases: array<vec4<f16>>;
@group(0) @binding(3) var<storage, read> affine: array<vec4<f32>>;
@group(0) @binding(4) var<uniform> parameters: Parameters;

var<workgroup> weight_cache: array<vec4<f16>, 1600>;

@compute @workgroup_size(128)
fn main(
  @builtin(local_invocation_id) local_id: vec3<u32>,
  @builtin(workgroup_id) workgroup_id: vec3<u32>,
) {
  let output_group = workgroup_id.x;
  let batch = workgroup_id.y;
  let cached_vectors = parameters.kernel_elements * parameters.padded_input_channels;
  var cache_index = local_id.x;
  while (cache_index < cached_vectors) {
    let kernel_index = cache_index / parameters.padded_input_channels;
    let input_scalar = cache_index - kernel_index * parameters.padded_input_channels;
    let input_group = input_scalar / 4u;
    let input_lane = input_scalar & 3u;
    let packed_index =
      (((kernel_index * parameters.output_groups + output_group) * parameters.input_groups +
        input_group) * 4u + input_lane);
    weight_cache[cache_index] = weights[packed_index];
    cache_index += 128u;
  }
  workgroupBarrier();

  let output_frame = workgroup_id.z * 128u + local_id.x;
  if (output_frame >= parameters.output_frames || batch >= parameters.batch_size) {
    return;
  }

  var accumulators = vec4<f32>(biases[output_group]);
  for (var kernel_index = 0u; kernel_index < parameters.kernel_elements; kernel_index += 1u) {
    let source_frame =
      i32(output_frame * parameters.stride + kernel_index * parameters.dilation) -
      i32(parameters.pad_left);
    if (source_frame < 0 || source_frame >= i32(parameters.input_frames)) {
      continue;
    }
    for (var input_channel = 0u; input_channel < parameters.input_channels; input_channel += 1u) {
      let input_index =
        parameters.input_offset +
        ((batch * parameters.input_storage_channels + parameters.input_channel_offset + input_channel) * parameters.input_frames +
          u32(source_frame));
      var input_value = f32(arena[input_index]);
      if (parameters.has_affine != 0u) {
        let input_group = input_channel / 4u;
        let input_lane = input_channel & 3u;
        let scale = affine[input_group * 2u][input_lane];
        let shift = affine[input_group * 2u + 1u][input_lane];
        input_value = max(f32(f16(input_value * scale + shift)), 0.0);
      }
      let cached_index = kernel_index * parameters.padded_input_channels + input_channel;
      accumulators = fma(
        vec4<f32>(input_value),
        vec4<f32>(weight_cache[cached_index]),
        accumulators,
      );
    }
  }

  var rounded = vec4<f16>(accumulators);
  if (parameters.output_relu != 0u) {
    rounded = max(rounded, vec4<f16>(f16(0.0)));
  }
  let output_channel_base = output_group * 4u;
  for (var lane = 0u; lane < 4u; lane += 1u) {
    let output_channel = output_channel_base + lane;
    if (output_channel < parameters.output_channels) {
      let output_index =
        parameters.output_offset +
        ((batch * parameters.output_storage_channels + parameters.output_channel_offset + output_channel) * parameters.output_frames +
          output_frame);
      arena[output_index] = rounded[lane];
    }
  }
}
`,X=32,zi=X/4,Qe=150,hc=128,Xt=64,Oi="tile1-split",Lr="tile4-fold",Jt="float16",dc={"tile1-split":{outputTile:1,foldTimeTail:!1},"tile1-fold":{outputTile:1,foldTimeTail:!0},"tile2-fold":{outputTile:2,foldTimeTail:!0},"tile4-fold":{outputTile:4,foldTimeTail:!0}};function Zt(a){const e=dc[a];return{...e,firstWorkgroupStorageBytes:e.outputTile*9*8,convWorkgroupStorageBytes:e.outputTile*320*8}}function os(a,e,t){if(!Number.isSafeInteger(e)||e<=0)throw new RangeError("FCM batch size must be a positive integer");if(!Number.isSafeInteger(t)||t<=0)throw new RangeError("FCM output frequency must be a positive integer");const r=Zt(a);return[zi/r.outputTile,e*t,r.foldTimeTail?1:gc(Qe,hc)]}class us{constructor(e,t,r,n,s){this.label=e,this.pipeline=t,this.bindGroup=r,this.uniform=n,this.workgroups=s}label;pipeline;bindGroup;uniform;workgroups;gpuBufferBytes=Xt;destroyed=!1;encode(e,t){if(this.destroyed)throw new Error(`CAM++ FCM dispatch ${this.label} is destroyed`);const r=t===void 0?{label:this.label}:{label:this.label,timestampWrites:t},n=e.beginComputePass(r);n.setPipeline(this.pipeline),n.setBindGroup(0,this.bindGroup),n.dispatchWorkgroups(...this.workgroups),n.end()}record(e){if(this.destroyed)throw new Error(`CAM++ FCM dispatch ${this.label} is destroyed`);e.setPipeline(this.pipeline),e.setBindGroup(0,this.bindGroup),e.dispatchWorkgroups(...this.workgroups)}destroy(){this.destroyed||(this.destroyed=!0,this.uniform.destroy())}}class ln{constructor(e,t,r,n,s,i,o,u,c){this.device=e,this.gpuPackage=t,this.arena=r,this.firstPipeline=n,this.firstLayout=s,this.convPipeline=i,this.convLayout=o,this.variant=u,this.accumulation=c}device;gpuPackage;arena;firstPipeline;firstLayout;convPipeline;convLayout;variant;accumulation;static async create(e,t,r,n=Lr,s=Jt){const i=t.metadata.contract.internalDtype,o=te(i);let u=n,c=Zt(u);i==="float32"&&c.convWorkgroupStorageBytes*2>e.limits.maxComputeWorkgroupStorageSize&&u==="tile4-fold"&&(u="tile2-fold",c=Zt(u));const l=c.convWorkgroupStorageBytes*(o/2);if(e.limits.maxComputeWorkgroupStorageSize<l)throw new Error(`CAM++ FCM ${u} requires ${l} workgroup bytes`);const f=e.createBindGroupLayout({label:"senko-campplus-fcm-first-bindings",entries:[Xe(0),ls(1),Xe(2),Xe(3),fs(4)]}),d=e.createBindGroupLayout({label:"senko-campplus-fcm-conv-bindings",entries:[ls(0),Xe(1),Xe(2),Xe(3),Xe(4),fs(5)]}),p=u===Lr&&s===Jt?"":`-${u}-${s}`,[h,g]=await Promise.all([gs(e,`senko-campplus-fcm-first${p}`,Ye(wc(u,s),i),f),gs(e,`senko-campplus-fcm-conv${p}`,Ye(bc(u,s),i),d)]);return new ln(e,t,r,h,f,g,d,u,s)}createFirstDispatch(e){const t=this.convWeight(e.convolution,X,1,9),r=this.convBias(e.convolution,X),n=e.batchSize*Qe*80*4,s=te(this.gpuPackage.metadata.contract.internalDtype);if(fa(e.output,e.batchSize*X*80*Qe*s,this.arena.byteLength),e.input.size<n)throw new Error("FCM FP32 input buffer is too small");const i=new Uint32Array([e.output.byteOffset/s,e.batchSize,80,Qe,zi,0,0,0,0,0,0,0,0,0,0,0]),o=ps(this.device,`${e.label}-parameters`,i);try{const u=this.device.createBindGroup({label:`${e.label}-bindings`,layout:this.firstLayout,entries:[{binding:0,resource:{buffer:e.input,size:n}},hs(1,this.arena),ft(2,this.gpuPackage.weightsBuffer,t),ft(3,this.gpuPackage.weightsBuffer,r),{binding:4,resource:{buffer:o,size:Xt}}]});return new us(e.label,this.firstPipeline,u,o,os(this.variant,e.batchSize,80))}catch(u){throw o.destroy(),u}}createConvDispatch(e){const t=this.convWeight(e.convolution,X,X,9),r=this.convBias(e.convolution,X),n=e.residual.kind==="learned"?this.convWeight(e.residual.convolution,X,X,1):void 0,s=e.residual.kind==="learned"?this.convBias(e.residual.convolution,X):void 0;pc(e);const i=te(this.gpuPackage.metadata.contract.internalDtype);fa(e.input,e.batchSize*X*e.inputFreq*Qe*i,this.arena.byteLength),fa(e.output,e.batchSize*X*e.outputFreq*Qe*i,this.arena.byteLength);let o=0,u=e.outputFreq,c=1,l=0;if(e.residual.kind!=="none"){const p=e.residual.kind==="learned"?e.residual.inputFreq:e.outputFreq;fa(e.residual.input,e.batchSize*X*p*Qe*i,this.arena.byteLength),o=e.residual.input.byteOffset/i,u=p,c=e.residual.kind==="learned"?e.residual.strideFreq:1,l=e.residual.kind==="learned"?2:1}if(cs(e.input,e.output)||e.residual.kind!=="none"&&cs(e.residual.input,e.output))throw new Error(`${e.label} FCM input and output ranges overlap`);const f=new Uint32Array([e.input.byteOffset/i,o,e.output.byteOffset/i,e.batchSize,e.inputFreq,e.outputFreq,Qe,e.strideFreq,u,c,l,e.outputRelu?1:0,0,0,0,0]),d=ps(this.device,`${e.label}-parameters`,f);try{const p=this.device.createBindGroup({label:`${e.label}-bindings`,layout:this.convLayout,entries:[hs(0,this.arena),ft(1,this.gpuPackage.weightsBuffer,t),ft(2,this.gpuPackage.weightsBuffer,r),n===void 0?ds(3,this.gpuPackage.weightsBuffer):ft(3,this.gpuPackage.weightsBuffer,n),s===void 0?ds(4,this.gpuPackage.weightsBuffer):ft(4,this.gpuPackage.weightsBuffer,s),{binding:5,resource:{buffer:d,size:Xt}}]});return new us(e.label,this.convPipeline,p,d,os(this.variant,e.batchSize,e.outputFreq))}catch(p){throw d.destroy(),p}}convWeight(e,t,r,n){const s=this.gpuPackage.section(e.weight);if(s.kind!=="conv_weight"||s.logicalShape[0]!==t||s.logicalShape[1]!==r||mc(s.logicalShape.slice(2))!==n)throw new Error(`Unexpected FCM weight section ${s.id}`);return s}convBias(e,t){const r=this.gpuPackage.section(e.bias);if(r.kind!=="conv_bias"||r.logicalShape[0]!==t)throw new Error(`Unexpected FCM bias section ${r.id}`);return r}}function pc(a){const e=Math.floor((a.inputFreq+2-3)/a.strideFreq)+1;if(a.outputFreq!==e||![1,2].includes(a.strideFreq))throw new Error(`${a.label} has invalid FCM frequency dimensions`);if(a.residual.kind==="identity"&&(a.inputFreq!==a.outputFreq||a.strideFreq!==1))throw new Error(`${a.label} identity residual shape mismatch`);if(a.residual.kind==="learned"&&a.outputFreq!==Math.ceil(a.residual.inputFreq/a.residual.strideFreq))throw new Error(`${a.label} learned residual shape mismatch`)}function fa(a,e,t){if(a.byteLength<e||a.byteOffset+a.byteLength>t)throw new RangeError(`FCM arena slice ${a.label} is too small`)}function cs(a,e){return a.byteOffset<e.byteOffset+e.byteLength&&e.byteOffset<a.byteOffset+a.byteLength}function Xe(a){return{binding:a,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}}}function ls(a){return{binding:a,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}}}function fs(a){return{binding:a,visibility:GPUShaderStage.COMPUTE,buffer:{type:"uniform",minBindingSize:Xt}}}function hs(a,e){return{binding:a,resource:{buffer:e.buffer,size:e.byteLength}}}function ft(a,e,t){return{binding:a,resource:{buffer:e,offset:t.byteOffset,size:t.byteLength}}}function ds(a,e){return{binding:a,resource:{buffer:e,offset:0,size:256}}}function ps(a,e,t){const r=a.createBuffer({label:e,size:Xt,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});return a.queue.writeBuffer(r,0,t),r}async function gs(a,e,t,r){const n=a.createShaderModule({label:e,code:t}),i=(await n.getCompilationInfo()).messages.filter(o=>o.type==="error");if(i.length>0)throw new Error(`${e} WGSL failed: ${i.map(o=>o.message).join("; ")}`);return a.createComputePipelineAsync({label:e,layout:a.createPipelineLayout({bindGroupLayouts:[r]}),compute:{module:n,entryPoint:"main"}})}function gc(a,e){return Math.floor((a+e-1)/e)}function mc(a){return a.reduce((e,t)=>e*t,1)}const _c=`
enable f16;

struct Parameters {
  output_offset: u32,
  batch_size: u32,
  features: u32,
  frames: u32,
  output_groups: u32,
  r0: u32, r1: u32, r2: u32, r3: u32, r4: u32, r5: u32,
  r6: u32, r7: u32, r8: u32, r9: u32, r10: u32,
}

@group(0) @binding(0) var<storage, read> input: array<f32>;
@group(0) @binding(1) var<storage, read_write> arena: array<f16>;
@group(0) @binding(2) var<storage, read> weights: array<vec4<f16>>;
@group(0) @binding(3) var<storage, read> biases: array<vec4<f16>>;
@group(0) @binding(4) var<uniform> parameters: Parameters;
var<workgroup> weight_cache: array<vec4<f16>, 9>;

@compute @workgroup_size(128)
fn main(@builtin(local_invocation_id) local_id: vec3<u32>, @builtin(workgroup_id) group: vec3<u32>) {
  let output_group = group.x;
  let batch = group.y / parameters.features;
  let output_freq = group.y % parameters.features;
  var index = local_id.x;
  while (index < 9u) {
    // Packed convolution weights are [kernel, output_group, input_group, input_lane].
    // The first convolution has one padded input group and only lane zero is live.
    weight_cache[index] =
      weights[(index * parameters.output_groups + output_group) * 4u];
    index += 128u;
  }
  workgroupBarrier();
  let output_time = group.z * 128u + local_id.x;
  if (output_time >= parameters.frames || batch >= parameters.batch_size) { return; }
  var accumulator = vec4<f32>(biases[output_group]);
  for (var kernel_freq = 0u; kernel_freq < 3u; kernel_freq += 1u) {
    let source_freq = i32(output_freq + kernel_freq) - 1;
    if (source_freq < 0 || source_freq >= i32(parameters.features)) { continue; }
    for (var kernel_time = 0u; kernel_time < 3u; kernel_time += 1u) {
      let source_time = i32(output_time + kernel_time) - 1;
      if (source_time < 0 || source_time >= i32(parameters.frames)) { continue; }
      let input_index =
        (batch * parameters.frames + u32(source_time)) * parameters.features + u32(source_freq);
      let value = f32(f16(input[input_index]));
      accumulator = fma(
        vec4<f32>(value),
        vec4<f32>(weight_cache[kernel_freq * 3u + kernel_time]),
        accumulator,
      );
    }
  }
  let rounded = max(vec4<f16>(accumulator), vec4<f16>(f16(0.0)));
  let output_channel = output_group * 4u;
  for (var lane = 0u; lane < 4u; lane += 1u) {
    let output_index =
      parameters.output_offset +
      (((batch * 32u + output_channel + lane) * parameters.features + output_freq) * parameters.frames + output_time);
    arena[output_index] = rounded[lane];
  }
}
`,Ac=`
enable f16;

struct Parameters {
  input_offset: u32,
  residual_offset: u32,
  output_offset: u32,
  batch_size: u32,
  input_freq: u32,
  output_freq: u32,
  frames: u32,
  stride_freq: u32,
  residual_input_freq: u32,
  residual_stride_freq: u32,
  residual_mode: u32,
  output_relu: u32,
  r0: u32, r1: u32, r2: u32, r3: u32,
}

@group(0) @binding(0) var<storage, read_write> arena: array<f16>;
@group(0) @binding(1) var<storage, read> weights: array<vec4<f16>>;
@group(0) @binding(2) var<storage, read> biases: array<vec4<f16>>;
@group(0) @binding(3) var<storage, read> shortcut_weights: array<vec4<f16>>;
@group(0) @binding(4) var<storage, read> shortcut_biases: array<vec4<f16>>;
@group(0) @binding(5) var<uniform> parameters: Parameters;
var<workgroup> weight_cache: array<vec4<f16>, 320>;

@compute @workgroup_size(128)
fn main(@builtin(local_invocation_id) local_id: vec3<u32>, @builtin(workgroup_id) group: vec3<u32>) {
  let output_group = group.x;
  let batch = group.y / parameters.output_freq;
  let output_freq = group.y % parameters.output_freq;
  var cache_index = local_id.x;
  while (cache_index < 288u) {
    let kernel = cache_index / 32u;
    let input_channel = cache_index - kernel * 32u;
    let input_group = input_channel / 4u;
    let input_lane = input_channel & 3u;
    let packed_index = ((kernel * 8u + output_group) * 8u + input_group) * 4u + input_lane;
    weight_cache[cache_index] = weights[packed_index];
    cache_index += 128u;
  }
  if (parameters.residual_mode == 2u) {
    var shortcut_index = local_id.x;
    while (shortcut_index < 32u) {
      let input_group = shortcut_index / 4u;
      let input_lane = shortcut_index & 3u;
      let packed_index = (output_group * 8u + input_group) * 4u + input_lane;
      weight_cache[288u + shortcut_index] = shortcut_weights[packed_index];
      shortcut_index += 128u;
    }
  }
  workgroupBarrier();
  let output_time = group.z * 128u + local_id.x;
  if (output_time >= parameters.frames || batch >= parameters.batch_size) { return; }

  var main = vec4<f32>(biases[output_group]);
  for (var kernel_freq = 0u; kernel_freq < 3u; kernel_freq += 1u) {
    let source_freq = i32(output_freq * parameters.stride_freq + kernel_freq) - 1;
    if (source_freq < 0 || source_freq >= i32(parameters.input_freq)) { continue; }
    for (var kernel_time = 0u; kernel_time < 3u; kernel_time += 1u) {
      let source_time = i32(output_time + kernel_time) - 1;
      if (source_time < 0 || source_time >= i32(parameters.frames)) { continue; }
      let kernel = kernel_freq * 3u + kernel_time;
      let channel_stride = parameters.input_freq * parameters.frames;
      for (var input_group = 0u; input_group < 8u; input_group += 1u) {
        let input_channel = input_group * 4u;
        let input_index =
          parameters.input_offset +
          (((batch * 32u + input_channel) * parameters.input_freq + u32(source_freq)) * parameters.frames + u32(source_time));
        let weight_index = kernel * 32u + input_channel;
        main = fma(vec4<f32>(f32(arena[input_index])), vec4<f32>(weight_cache[weight_index]), main);
        main = fma(vec4<f32>(f32(arena[input_index + channel_stride])), vec4<f32>(weight_cache[weight_index + 1u]), main);
        main = fma(vec4<f32>(f32(arena[input_index + 2u * channel_stride])), vec4<f32>(weight_cache[weight_index + 2u]), main);
        main = fma(vec4<f32>(f32(arena[input_index + 3u * channel_stride])), vec4<f32>(weight_cache[weight_index + 3u]), main);
      }
    }
  }
  let main_rounded = vec4<f16>(main);
  var result = main_rounded;
  if (parameters.residual_mode == 1u) {
    let output_channel = output_group * 4u;
    for (var lane = 0u; lane < 4u; lane += 1u) {
      let residual_index =
        parameters.residual_offset +
        (((batch * 32u + output_channel + lane) * parameters.residual_input_freq + output_freq) * parameters.frames + output_time);
      result[lane] = f16(main_rounded[lane] + arena[residual_index]);
    }
  } else if (parameters.residual_mode == 2u) {
    var shortcut = vec4<f32>(shortcut_biases[output_group]);
    let source_freq = output_freq * parameters.residual_stride_freq;
    let residual_channel_stride = parameters.residual_input_freq * parameters.frames;
    for (var input_group = 0u; input_group < 8u; input_group += 1u) {
      let input_channel = input_group * 4u;
      let input_index =
        parameters.residual_offset +
        (((batch * 32u + input_channel) * parameters.residual_input_freq + source_freq) * parameters.frames + output_time);
      shortcut = fma(vec4<f32>(f32(arena[input_index])), vec4<f32>(weight_cache[288u + input_channel]), shortcut);
      shortcut = fma(vec4<f32>(f32(arena[input_index + residual_channel_stride])), vec4<f32>(weight_cache[289u + input_channel]), shortcut);
      shortcut = fma(vec4<f32>(f32(arena[input_index + 2u * residual_channel_stride])), vec4<f32>(weight_cache[290u + input_channel]), shortcut);
      shortcut = fma(vec4<f32>(f32(arena[input_index + 3u * residual_channel_stride])), vec4<f32>(weight_cache[291u + input_channel]), shortcut);
    }
    result = vec4<f16>(main_rounded + vec4<f16>(shortcut));
  }
  if (parameters.output_relu != 0u) {
    result = max(result, vec4<f16>(f16(0.0)));
  }
  let output_channel = output_group * 4u;
  for (var lane = 0u; lane < 4u; lane += 1u) {
    let output_index =
      parameters.output_offset +
      (((batch * 32u + output_channel + lane) * parameters.output_freq + output_freq) * parameters.frames + output_time);
    arena[output_index] = result[lane];
  }
}
`;function wc(a,e=Jt){if(a===Oi){if(e!=="float32")throw new Error("The split-tail FCM variant supports FP32 accumulation only");return _c}const{outputTile:t,foldTimeTail:r}=Zt(a);if(!r)throw new Error(`FCM ${a} must use the retained baseline shader`);const n=Array.from({length:t},(o,u)=>e==="float16"?`    var accumulator_${u} = biases[first_output_group + ${u}u];`:`    var accumulator_${u} = vec4<f32>(biases[first_output_group + ${u}u]);`).join(`
`),s=Array.from({length:t},(o,u)=>e==="float32"?`        accumulator_${u} = fma(
          vec4<f32>(value),
          vec4<f32>(weight_cache[${u*9}u + kernel]),
          accumulator_${u},
        );`:`        accumulator_${u} = fma(
          vec4<f16>(f16(value)),
          weight_cache[${u*9}u + kernel],
          accumulator_${u},
        );`).join(`
`),i=Array.from({length:t},(o,u)=>{const c=e==="float16"?`accumulator_${u}`:`vec4<f16>(accumulator_${u})`;return`    store_output(
      first_output_group + ${u}u,
      batch,
      output_freq,
      output_time,
      max(${c}, vec4<f16>(f16(0.0))),
    );`}).join(`
`);return`
enable f16;

struct Parameters {
  output_offset: u32,
  batch_size: u32,
  features: u32,
  frames: u32,
  output_groups: u32,
  r0: u32, r1: u32, r2: u32, r3: u32, r4: u32, r5: u32,
  r6: u32, r7: u32, r8: u32, r9: u32, r10: u32,
}

@group(0) @binding(0) var<storage, read> input: array<f32>;
@group(0) @binding(1) var<storage, read_write> arena: array<f16>;
@group(0) @binding(2) var<storage, read> weights: array<vec4<f16>>;
@group(0) @binding(3) var<storage, read> biases: array<vec4<f16>>;
@group(0) @binding(4) var<uniform> parameters: Parameters;
var<workgroup> weight_cache: array<vec4<f16>, ${t*9}>;

fn store_output(
  output_group: u32,
  batch: u32,
  output_freq: u32,
  output_time: u32,
  value: vec4<f16>,
) {
  let output_channel = output_group * 4u;
  let channel_stride = parameters.features * parameters.frames;
  let output_index =
    parameters.output_offset +
    (((batch * 32u + output_channel) * parameters.features + output_freq) * parameters.frames + output_time);
  arena[output_index] = value[0];
  arena[output_index + channel_stride] = value[1];
  arena[output_index + 2u * channel_stride] = value[2];
  arena[output_index + 3u * channel_stride] = value[3];
}

@compute @workgroup_size(128)
fn main(
  @builtin(local_invocation_id) local_id: vec3<u32>,
  @builtin(workgroup_id) group: vec3<u32>,
) {
  let first_output_group = group.x * ${t}u;
  let batch = group.y / parameters.features;
  let output_freq = group.y % parameters.features;
  var cache_index = local_id.x;
  while (cache_index < ${t*9}u) {
    let tile = cache_index / 9u;
    let kernel = cache_index - tile * 9u;
    let output_group = first_output_group + tile;
    // Packed convolution weights are [kernel, output_group, input_group, input_lane].
    // The first convolution has one padded input group and only lane zero is live.
    weight_cache[cache_index] =
      weights[(kernel * parameters.output_groups + output_group) * 4u];
    cache_index += 128u;
  }
  workgroupBarrier();
  if (batch >= parameters.batch_size) { return; }

  var output_time = local_id.x;
  while (output_time < parameters.frames) {
${n}
    for (var kernel_freq = 0u; kernel_freq < 3u; kernel_freq += 1u) {
      let source_freq = i32(output_freq + kernel_freq) - 1;
      if (source_freq < 0 || source_freq >= i32(parameters.features)) { continue; }
      for (var kernel_time = 0u; kernel_time < 3u; kernel_time += 1u) {
        let source_time = i32(output_time + kernel_time) - 1;
        if (source_time < 0 || source_time >= i32(parameters.frames)) { continue; }
        let input_index =
          (batch * parameters.frames + u32(source_time)) * parameters.features + u32(source_freq);
        let value = f32(f16(input[input_index]));
        let kernel = kernel_freq * 3u + kernel_time;
${s}
      }
    }
${i}
    output_time += 128u;
  }
}
`}function bc(a,e=Jt){if(a===Oi){if(e!=="float32")throw new Error("The split-tail FCM variant supports FP32 accumulation only");return Ac}const{outputTile:t,foldTimeTail:r}=Zt(a);if(!r)throw new Error(`FCM ${a} must use the retained baseline shader`);const n=Array.from({length:t},(p,h)=>e==="float16"?`    var main_${h} = biases[first_output_group + ${h}u];`:`    var main_${h} = vec4<f32>(biases[first_output_group + ${h}u]);`).join(`
`),s=Array.from({length:t},(p,h)=>{const g=h*320;return e!=="float32"?`        main_${h} = fma(vec4<f16>(f16(input_0)), weight_cache[${g}u + weight_index], main_${h});
        main_${h} = fma(vec4<f16>(f16(input_1)), weight_cache[${g+1}u + weight_index], main_${h});
        main_${h} = fma(vec4<f16>(f16(input_2)), weight_cache[${g+2}u + weight_index], main_${h});
        main_${h} = fma(vec4<f16>(f16(input_3)), weight_cache[${g+3}u + weight_index], main_${h});`:`        main_${h} = fma(vec4<f32>(input_0), vec4<f32>(weight_cache[${g}u + weight_index]), main_${h});
        main_${h} = fma(vec4<f32>(input_1), vec4<f32>(weight_cache[${g+1}u + weight_index]), main_${h});
        main_${h} = fma(vec4<f32>(input_2), vec4<f32>(weight_cache[${g+2}u + weight_index]), main_${h});
        main_${h} = fma(vec4<f32>(input_3), vec4<f32>(weight_cache[${g+3}u + weight_index]), main_${h});`}).join(`
`),i=Array.from({length:t},(p,h)=>{const g=e==="float16"?`main_${h}`:`vec4<f16>(main_${h})`;return`    let main_rounded_${h} = ${g};
    var result_${h} = main_rounded_${h};`}).join(`
`),o=Array.from({length:t},(p,h)=>`    {
      let output_channel = (first_output_group + ${h}u) * 4u;
      for (var lane = 0u; lane < 4u; lane += 1u) {
        let residual_index =
          parameters.residual_offset +
          (((batch * 32u + output_channel + lane) * parameters.residual_input_freq + output_freq) * parameters.frames + output_time);
        result_${h}[lane] = f16(main_rounded_${h}[lane] + arena[residual_index]);
      }
    }`).join(`
`),u=Array.from({length:t},(p,h)=>e==="float16"?`    var shortcut_${h} = shortcut_biases[first_output_group + ${h}u];`:`    var shortcut_${h} = vec4<f32>(shortcut_biases[first_output_group + ${h}u]);`).join(`
`),c=Array.from({length:t},(p,h)=>{const g=h*320+288;return e!=="float32"?`      shortcut_${h} = fma(vec4<f16>(f16(input_0)), weight_cache[${g}u + input_channel], shortcut_${h});
      shortcut_${h} = fma(vec4<f16>(f16(input_1)), weight_cache[${g+1}u + input_channel], shortcut_${h});
      shortcut_${h} = fma(vec4<f16>(f16(input_2)), weight_cache[${g+2}u + input_channel], shortcut_${h});
      shortcut_${h} = fma(vec4<f16>(f16(input_3)), weight_cache[${g+3}u + input_channel], shortcut_${h});`:`      shortcut_${h} = fma(vec4<f32>(input_0), vec4<f32>(weight_cache[${g}u + input_channel]), shortcut_${h});
      shortcut_${h} = fma(vec4<f32>(input_1), vec4<f32>(weight_cache[${g+1}u + input_channel]), shortcut_${h});
      shortcut_${h} = fma(vec4<f32>(input_2), vec4<f32>(weight_cache[${g+2}u + input_channel]), shortcut_${h});
      shortcut_${h} = fma(vec4<f32>(input_3), vec4<f32>(weight_cache[${g+3}u + input_channel]), shortcut_${h});`}).join(`
`),l=Array.from({length:t},(p,h)=>{const g=e==="float16"?`shortcut_${h}`:`vec4<f16>(shortcut_${h})`;return`    result_${h} = vec4<f16>(main_rounded_${h} + ${g});`}).join(`
`),f=Array.from({length:t},(p,h)=>`      result_${h} = max(result_${h}, vec4<f16>(f16(0.0)));`).join(`
`),d=Array.from({length:t},(p,h)=>`    store_output(first_output_group + ${h}u, batch, output_freq, output_time, result_${h});`).join(`
`);return`
enable f16;

struct Parameters {
  input_offset: u32,
  residual_offset: u32,
  output_offset: u32,
  batch_size: u32,
  input_freq: u32,
  output_freq: u32,
  frames: u32,
  stride_freq: u32,
  residual_input_freq: u32,
  residual_stride_freq: u32,
  residual_mode: u32,
  output_relu: u32,
  r0: u32, r1: u32, r2: u32, r3: u32,
}

@group(0) @binding(0) var<storage, read_write> arena: array<f16>;
@group(0) @binding(1) var<storage, read> weights: array<vec4<f16>>;
@group(0) @binding(2) var<storage, read> biases: array<vec4<f16>>;
@group(0) @binding(3) var<storage, read> shortcut_weights: array<vec4<f16>>;
@group(0) @binding(4) var<storage, read> shortcut_biases: array<vec4<f16>>;
@group(0) @binding(5) var<uniform> parameters: Parameters;
var<workgroup> weight_cache: array<vec4<f16>, ${t*320}>;

fn store_output(
  output_group: u32,
  batch: u32,
  output_freq: u32,
  output_time: u32,
  value: vec4<f16>,
) {
  let output_channel = output_group * 4u;
  let channel_stride = parameters.output_freq * parameters.frames;
  let output_index =
    parameters.output_offset +
    (((batch * 32u + output_channel) * parameters.output_freq + output_freq) * parameters.frames + output_time);
  arena[output_index] = value[0];
  arena[output_index + channel_stride] = value[1];
  arena[output_index + 2u * channel_stride] = value[2];
  arena[output_index + 3u * channel_stride] = value[3];
}

@compute @workgroup_size(128)
fn main(
  @builtin(local_invocation_id) local_id: vec3<u32>,
  @builtin(workgroup_id) group: vec3<u32>,
) {
  let first_output_group = group.x * ${t}u;
  let batch = group.y / parameters.output_freq;
  let output_freq = group.y % parameters.output_freq;
  var cache_index = local_id.x;
  while (cache_index < ${t*288}u) {
    let tile = cache_index / 288u;
    let tile_index = cache_index - tile * 288u;
    let kernel = tile_index / 32u;
    let input_channel = tile_index - kernel * 32u;
    let input_group = input_channel / 4u;
    let input_lane = input_channel & 3u;
    let output_group = first_output_group + tile;
    let packed_index =
      ((kernel * 8u + output_group) * 8u + input_group) * 4u + input_lane;
    weight_cache[tile * 320u + tile_index] = weights[packed_index];
    cache_index += 128u;
  }
  if (parameters.residual_mode == 2u) {
    var shortcut_index = local_id.x;
    while (shortcut_index < ${t*32}u) {
      let tile = shortcut_index / 32u;
      let input_channel = shortcut_index - tile * 32u;
      let input_group = input_channel / 4u;
      let input_lane = input_channel & 3u;
      let output_group = first_output_group + tile;
      let packed_index = (output_group * 8u + input_group) * 4u + input_lane;
      weight_cache[tile * 320u + 288u + input_channel] = shortcut_weights[packed_index];
      shortcut_index += 128u;
    }
  }
  workgroupBarrier();
  if (batch >= parameters.batch_size) { return; }

  var output_time = local_id.x;
  while (output_time < parameters.frames) {
${n}
    for (var kernel_freq = 0u; kernel_freq < 3u; kernel_freq += 1u) {
      let source_freq = i32(output_freq * parameters.stride_freq + kernel_freq) - 1;
      if (source_freq < 0 || source_freq >= i32(parameters.input_freq)) { continue; }
      for (var kernel_time = 0u; kernel_time < 3u; kernel_time += 1u) {
        let source_time = i32(output_time + kernel_time) - 1;
        if (source_time < 0 || source_time >= i32(parameters.frames)) { continue; }
        let kernel = kernel_freq * 3u + kernel_time;
        let channel_stride = parameters.input_freq * parameters.frames;
        for (var input_group = 0u; input_group < 8u; input_group += 1u) {
          let input_channel = input_group * 4u;
          let input_index =
            parameters.input_offset +
            (((batch * 32u + input_channel) * parameters.input_freq + u32(source_freq)) * parameters.frames + u32(source_time));
          let weight_index = kernel * 32u + input_channel;
          let input_0 = f32(arena[input_index]);
          let input_1 = f32(arena[input_index + channel_stride]);
          let input_2 = f32(arena[input_index + 2u * channel_stride]);
          let input_3 = f32(arena[input_index + 3u * channel_stride]);
${s}
        }
      }
    }
${i}
    if (parameters.residual_mode == 1u) {
${o}
    } else if (parameters.residual_mode == 2u) {
${u}
      let source_freq = output_freq * parameters.residual_stride_freq;
      let residual_channel_stride = parameters.residual_input_freq * parameters.frames;
      for (var input_group = 0u; input_group < 8u; input_group += 1u) {
        let input_channel = input_group * 4u;
        let input_index =
          parameters.residual_offset +
          (((batch * 32u + input_channel) * parameters.residual_input_freq + source_freq) * parameters.frames + output_time);
        let input_0 = f32(arena[input_index]);
        let input_1 = f32(arena[input_index + residual_channel_stride]);
        let input_2 = f32(arena[input_index + 2u * residual_channel_stride]);
        let input_3 = f32(arena[input_index + 3u * residual_channel_stride]);
${c}
      }
${l}
    }
    if (parameters.output_relu != 0u) {
${f}
    }
${d}
    output_time += 128u;
  }
}
`}const ms=128,Tr=512,Gi=Tr*2,yt=192,_s=75,Ba=64;class yc{constructor(e,t,r,n,s){this.label=e,this.pipeline=t,this.bindGroup=r,this.uniform=n,this.batchSize=s}label;pipeline;bindGroup;uniform;batchSize;gpuBufferBytes=Ba;destroyed=!1;encode(e,t){if(this.destroyed)throw new Error(`CAM++ final dispatch ${this.label} is destroyed`);const r=t===void 0?{label:this.label}:{label:this.label,timestampWrites:t},n=e.beginComputePass(r);n.setPipeline(this.pipeline),n.setBindGroup(0,this.bindGroup),n.dispatchWorkgroups(this.batchSize),n.end()}record(e){if(this.destroyed)throw new Error(`CAM++ final dispatch ${this.label} is destroyed`);e.setPipeline(this.pipeline),e.setBindGroup(0,this.bindGroup),e.dispatchWorkgroups(this.batchSize)}destroy(){this.destroyed||(this.destroyed=!0,this.uniform.destroy())}}class fn{constructor(e,t,r,n,s){this.device=e,this.gpuPackage=t,this.arena=r,this.pipeline=n,this.layout=s}device;gpuPackage;arena;pipeline;layout;static async create(e,t,r){if(e.limits.maxComputeInvocationsPerWorkgroup<ms)throw new Error(`CAM++ final kernel requires ${ms} workgroup lanes`);const n=e.createBindGroupLayout({label:"senko-campplus-final-stats-dense-bindings",entries:[$t(0,"read-only-storage"),$t(1,"read-only-storage"),$t(2,"read-only-storage"),$t(3,"read-only-storage"),$t(4,"storage"),{binding:5,visibility:GPUShaderStage.COMPUTE,buffer:{type:"uniform",minBindingSize:Ba}}]}),s=e.createShaderModule({label:"senko-campplus-final-stats-dense",code:Ye(Ec,t.metadata.contract.internalDtype)}),o=(await s.getCompilationInfo()).messages.filter(c=>c.type==="error");if(o.length>0)throw new Error(`CAM++ final WGSL failed: ${o.map(c=>c.message).join("; ")}`);const u=await e.createComputePipelineAsync({label:"senko-campplus-final-stats-dense",layout:e.createPipelineLayout({bindGroupLayouts:[n]}),compute:{module:s,entryPoint:"main"}});return new fn(e,t,r,u,n)}createDispatch(e){const t=this.gpuPackage.section(e.dense.weight),r=this.gpuPackage.section(e.dense.bias),n=this.gpuPackage.section(e.outputAffine),s=te(this.gpuPackage.metadata.contract.internalDtype);if(vc(t,r,n),!Number.isSafeInteger(e.batchSize)||e.batchSize<=0||!Number.isSafeInteger(e.inputStorageChannels)||e.inputStorageChannels<Tr)throw new RangeError(`${e.label} has an invalid final tensor contract`);const i=e.batchSize*e.inputStorageChannels*_s*s;if(e.input.byteOffset%256!==0||e.input.byteLength<i||e.input.byteOffset+e.input.byteLength>this.arena.byteLength)throw new RangeError(`${e.label} final input does not fit the arena`);const o=e.batchSize*yt*4;if(e.output.size<o)throw new RangeError(`${e.label} final FP32 output buffer is too small`);const u=new Uint32Array([e.input.byteOffset/s,e.batchSize,Tr,e.inputStorageChannels,_s,yt,Gi/4,yt/4,0,0,0,0,0,0,0,0]),c=this.device.createBuffer({label:`${e.label}-parameters`,size:Ba,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});this.device.queue.writeBuffer(c,0,u);try{const l=this.device.createBindGroup({label:`${e.label}-bindings`,layout:this.layout,entries:[{binding:0,resource:{buffer:this.arena.buffer,size:this.arena.byteLength}},ir(1,this.gpuPackage.weightsBuffer,t),ir(2,this.gpuPackage.weightsBuffer,r),ir(3,this.gpuPackage.weightsBuffer,n),{binding:4,resource:{buffer:e.output,size:o}},{binding:5,resource:{buffer:c,size:Ba}}]});return new yc(e.label,this.pipeline,l,c,e.batchSize)}catch(l){throw c.destroy(),l}}}function vc(a,e,t){if(a.kind!=="conv_weight"||a.layout!=="K_O4_I4_I_O"||a.logicalShape[0]!==yt||a.logicalShape[1]!==Gi||a.logicalShape[2]!==1||e.kind!=="conv_bias"||e.logicalShape[0]!==yt||t.kind!=="batch_norm_affine"||t.logicalShape[0]!==yt)throw new Error("Packed CAM++ final sections do not match the static graph")}function $t(a,e){return{binding:a,visibility:GPUShaderStage.COMPUTE,buffer:{type:e}}}function ir(a,e,t){return{binding:a,resource:{buffer:e,offset:t.byteOffset,size:t.byteLength}}}const Ec=`
enable f16;

struct Parameters {
  input_offset: u32,
  batch_size: u32,
  input_channels: u32,
  input_storage_channels: u32,
  frames: u32,
  output_channels: u32,
  statistic_groups: u32,
  output_groups: u32,
  r0: u32, r1: u32, r2: u32, r3: u32,
  r4: u32, r5: u32, r6: u32, r7: u32,
}

@group(0) @binding(0) var<storage, read> arena: array<f16>;
@group(0) @binding(1) var<storage, read> weights: array<vec4<f16>>;
@group(0) @binding(2) var<storage, read> biases: array<vec4<f16>>;
@group(0) @binding(3) var<storage, read> output_affine: array<vec4<f32>>;
@group(0) @binding(4) var<storage, read_write> output: array<f32>;
@group(0) @binding(5) var<uniform> parameters: Parameters;

var<workgroup> statistics: array<f16, 1024>;

@compute @workgroup_size(128)
fn main(
  @builtin(local_invocation_id) local_id: vec3<u32>,
  @builtin(workgroup_id) group: vec3<u32>,
) {
  let batch = group.x;
  if (batch >= parameters.batch_size) { return; }

  var channel = local_id.x;
  while (channel < parameters.input_channels) {
    let channel_base =
      parameters.input_offset +
      (batch * parameters.input_storage_channels + channel) * parameters.frames;
    var sum = 0.0;
    for (var frame = 0u; frame < parameters.frames; frame += 1u) {
      sum += f32(arena[channel_base + frame]);
    }
    let mean = f16(sum / f32(parameters.frames));
    statistics[channel] = mean;

    var squared_sum = 0.0;
    for (var frame = 0u; frame < parameters.frames; frame += 1u) {
      let centered = f16(arena[channel_base + frame] - mean);
      squared_sum += f32(f16(centered * centered));
    }
    let variance = f16(squared_sum / f32(parameters.frames));
    statistics[parameters.input_channels + channel] =
      sqrt(f16(variance + f16(0.00001)));
    channel += 128u;
  }
  workgroupBarrier();

  let output_group = local_id.x;
  if (output_group >= parameters.output_groups) { return; }
  var accumulator = vec4<f32>(biases[output_group]);
  for (var input_group = 0u; input_group < parameters.statistic_groups; input_group += 1u) {
    let statistic_base = input_group * 4u;
    let weight_base =
      (output_group * parameters.statistic_groups + input_group) * 4u;
    accumulator = fma(
      vec4<f32>(f32(statistics[statistic_base])),
      vec4<f32>(weights[weight_base]),
      accumulator,
    );
    accumulator = fma(
      vec4<f32>(f32(statistics[statistic_base + 1u])),
      vec4<f32>(weights[weight_base + 1u]),
      accumulator,
    );
    accumulator = fma(
      vec4<f32>(f32(statistics[statistic_base + 2u])),
      vec4<f32>(weights[weight_base + 2u]),
      accumulator,
    );
    accumulator = fma(
      vec4<f32>(f32(statistics[statistic_base + 3u])),
      vec4<f32>(weights[weight_base + 3u]),
      accumulator,
    );
  }
  let dense = vec4<f16>(accumulator);
  let scale = output_affine[output_group * 2u];
  let shift = output_affine[output_group * 2u + 1u];
  let rounded = max(
    vec4<f16>(vec4<f32>(dense) * scale + shift),
    vec4<f16>(f16(0.0)),
  );
  let output_channel = output_group * 4u;
  for (var lane = 0u; lane < 4u; lane += 1u) {
    output[batch * parameters.output_channels + output_channel + lane] =
      f32(rounded[lane]);
  }
}
`,Pc=128,Wi=1024,Sa=80,As=16384,kc="chunk512",Ga="float16";class Bc{constructor(e,t,r,n,s,i){this.label=e,this.outputTile=t,this.pipeline=r,this.bindGroup=n,this.uniform=s,this.workgroups=i}label;outputTile;pipeline;bindGroup;uniform;workgroups;gpuBufferBytes=Sa;destroyed=!1;encode(e,t){if(this.destroyed)throw new Error(`CAM++ transit ${this.label} is destroyed`);const r=t===void 0?{label:this.label}:{label:this.label,timestampWrites:t},n=e.beginComputePass(r);n.setPipeline(this.pipeline),n.setBindGroup(0,this.bindGroup),n.dispatchWorkgroups(...this.workgroups),n.end()}record(e){if(this.destroyed)throw new Error(`CAM++ transit ${this.label} is destroyed`);e.setPipeline(this.pipeline),e.setBindGroup(0,this.bindGroup),e.dispatchWorkgroups(...this.workgroups)}destroy(){this.destroyed||(this.destroyed=!0,this.uniform.destroy())}}class hn{constructor(e,t,r,n,s,i,o,u){this.device=e,this.gpuPackage=t,this.arena=r,this.variant=n,this.accumulation=s,this.outputTile=i,this.pipeline=o,this.layout=u}device;gpuPackage;arena;variant;accumulation;outputTile;pipeline;layout;static async create(e,t,r,n=kc,s=Ga){const i=t.metadata.contract.internalDtype,o=te(i);if(e.limits.maxComputeWorkgroupStorageSize<As)throw new Error(`CAM++ tiled transits require ${As} workgroup bytes`);const u=e.createBindGroupLayout({label:"senko-campplus-pointwise-transit-bindings",entries:[ha(0,"storage"),ha(1,"read-only-storage"),ha(2,"read-only-storage"),ha(3,"read-only-storage"),{binding:4,visibility:GPUShaderStage.COMPUTE,buffer:{type:"uniform",minBindingSize:Sa}}]});let c=n,l=(c==="chunk512"?512:1024)*2*4*o;if(l>e.limits.maxComputeWorkgroupStorageSize&&i==="float32"&&c==="full-cache"&&(c="chunk512",l=512*2*4*o),l>e.limits.maxComputeWorkgroupStorageSize)throw new Error(`CAM++ ${i} tiled transits require ${l} workgroup bytes`);const f=e.limits.maxComputeWorkgroupStorageSize>=l*2?4:2,d=await Mc(e,u,f,c,s,i);return new hn(e,t,r,c,s,f,d,u)}createDispatch(e){const t=te(this.gpuPackage.metadata.contract.internalDtype);Sc(e,this.arena.byteLength,t);const r=this.gpuPackage.section(e.convolution.weight),n=this.gpuPackage.section(e.convolution.bias),s=this.gpuPackage.section(e.preactivationAffine);Cc(e,r,n,s);const i=e.outputChannels/4,o=this.outputTile;if(i%o!==0)throw new Error(`${e.label} output groups are not divisible by tile ${o}`);const u=new Uint32Array([e.input.byteOffset/t,e.output.byteOffset/t,e.batchSize,e.inputChannels,e.outputChannels,e.frames,e.inputChannels/4,i,e.inputStorageChannels,e.outputStorageChannels,e.outputRelu?1:0,0,0,0,0,0,0,0,0,0]),c=this.device.createBuffer({label:`${e.label}-parameters`,size:Sa,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});this.device.queue.writeBuffer(c,0,u);try{const l=this.device.createBindGroup({label:`${e.label}-bindings`,layout:this.layout,entries:[{binding:0,resource:{buffer:this.arena.buffer,size:this.arena.byteLength}},or(1,this.gpuPackage.weightsBuffer,r),or(2,this.gpuPackage.weightsBuffer,n),or(3,this.gpuPackage.weightsBuffer,s),{binding:4,resource:{buffer:c,size:Sa}}]});return new Bc(e.label,o,this.pipeline,l,c,[i/o,e.batchSize,1])}catch(l){throw c.destroy(),l}}}function Sc(a,e,t){if(!Number.isSafeInteger(a.batchSize)||a.batchSize<=0||!Number.isSafeInteger(a.inputChannels)||a.inputChannels<=0||a.inputChannels>Wi||a.inputChannels%4!==0||!Number.isSafeInteger(a.outputChannels)||a.outputChannels<=0||a.outputChannels%16!==0||!Number.isSafeInteger(a.frames)||a.frames<=0||a.frames>Pc||a.inputStorageChannels<a.inputChannels||a.outputStorageChannels<a.outputChannels)throw new RangeError(`${a.label} has an invalid tiled-transit contract`);const r=a.batchSize*a.inputStorageChannels*a.frames*t,n=a.batchSize*a.outputStorageChannels*a.frames*t;if(ws(a.input,r,e),ws(a.output,n,e),xc(a.input,a.output))throw new Error(`${a.label} transit input and output overlap`)}function Cc(a,e,t,r){if(e.kind!=="conv_weight"||e.layout!=="K_O4_I4_I_O"||e.logicalShape[0]!==a.outputChannels||e.logicalShape[1]!==a.inputChannels||e.logicalShape[2]!==1||t.kind!=="conv_bias"||t.logicalShape[0]!==a.outputChannels||r.kind!=="batch_norm_affine"||r.logicalShape[0]!==a.inputChannels)throw new Error(`${a.label} packed sections do not match the tiled transit`)}function ws(a,e,t){if(a.byteOffset%256!==0||a.byteLength<e||a.byteOffset+a.byteLength>t)throw new RangeError(`CAM++ arena slice ${a.label} does not fit the tiled transit`)}function xc(a,e){return a.byteOffset<e.byteOffset+e.byteLength&&e.byteOffset<a.byteOffset+a.byteLength}function ha(a,e){return{binding:a,visibility:GPUShaderStage.COMPUTE,buffer:{type:e}}}function or(a,e,t){return{binding:a,resource:{buffer:e,offset:t.byteOffset,size:t.byteLength}}}async function Mc(a,e,t,r,n,s){const i=`senko-campplus-pointwise-transit-tile${t}-${r}-${n}`,o=a.createShaderModule({label:i,code:Ye(r==="chunk512"?Lc(t,n):$c(t,n),s)}),c=(await o.getCompilationInfo()).messages.filter(l=>l.type==="error");if(c.length>0)throw new Error(`${i} WGSL failed: ${c.map(l=>l.message).join("; ")}`);return a.createComputePipelineAsync({label:i,layout:a.createPipelineLayout({bindGroupLayouts:[e]}),compute:{module:o,entryPoint:"main"}})}function qi(a,e,t){const r=s=>t==="float16"?`vec4<f16>(activated_${s})`:`vec4<f32>(f32(activated_${s}))`,n=s=>{const i=`weight_cache[${e}${s}]`;return t==="float16"?i:`vec4<f32>(${i})`};return`      accumulator_${a} = fma(${r(0)}, ${n("")}, accumulator_${a});
      accumulator_${a} = fma(${r(1)}, ${n(" + 1u")}, accumulator_${a});
      accumulator_${a} = fma(${r(2)}, ${n(" + 2u")}, accumulator_${a});
      accumulator_${a} = fma(${r(3)}, ${n(" + 3u")}, accumulator_${a});`}function Qi(a,e,t){const r=`biases[first_output_group + ${e}u]`,n=t==="float16"?r:`vec4<f32>(${r})`;return`${a}var accumulator_${e} = ${n};`}function $c(a,e=Ga){const t=e==="float16"?"f16":"f32",r=e==="float16"?"accumulator":"vec4<f16>(accumulator)",n=Array.from({length:a},(o,u)=>Qi("    ",u,e)).join(`
`),s=Array.from({length:a},(o,u)=>{const c=`${u}u * parameters.input_channels + channel_base`;return qi(u,c,e)}).join(`
`),i=Array.from({length:a},(o,u)=>`    store_output(first_output_group + ${u}u, batch, frame, finish_output(accumulator_${u}));`).join(`
`);return`
enable f16;

struct Parameters {
  input_offset: u32,
  output_offset: u32,
  batch_size: u32,
  input_channels: u32,
  output_channels: u32,
  frames: u32,
  input_groups: u32,
  output_groups: u32,
  input_storage_channels: u32,
  output_storage_channels: u32,
  output_relu: u32,
  r0: u32, r1: u32, r2: u32, r3: u32, r4: u32,
  r5: u32, r6: u32, r7: u32, r8: u32,
}

@group(0) @binding(0) var<storage, read_write> arena: array<f16>;
@group(0) @binding(1) var<storage, read> weights: array<vec4<f16>>;
@group(0) @binding(2) var<storage, read> biases: array<vec4<f16>>;
@group(0) @binding(3) var<storage, read> affine: array<vec4<f32>>;
@group(0) @binding(4) var<uniform> parameters: Parameters;
var<workgroup> weight_cache: array<vec4<f16>, ${Wi*a}>;

fn finish_output(accumulator: vec4<${t}>) -> vec4<f16> {
  var rounded = ${r};
  if (parameters.output_relu != 0u) {
    rounded = max(rounded, vec4<f16>(f16(0.0)));
  }
  return rounded;
}

fn store_output(output_group: u32, batch: u32, frame: u32, value: vec4<f16>) {
  let output_channel = output_group * 4u;
  let base =
    parameters.output_offset +
    ((batch * parameters.output_storage_channels + output_channel) * parameters.frames + frame);
  arena[base] = value[0];
  arena[base + parameters.frames] = value[1];
  arena[base + 2u * parameters.frames] = value[2];
  arena[base + 3u * parameters.frames] = value[3];
}

@compute @workgroup_size(128)
fn main(
  @builtin(local_invocation_id) local_id: vec3<u32>,
  @builtin(workgroup_id) group: vec3<u32>,
) {
  let first_output_group = group.x * ${a}u;
  let batch = group.y;
  let cached_vectors = parameters.input_channels * ${a}u;
  var cache_index = local_id.x;
  while (cache_index < cached_vectors) {
    let tile = cache_index / parameters.input_channels;
    let input_channel = cache_index - tile * parameters.input_channels;
    let input_group = input_channel / 4u;
    let input_lane = input_channel & 3u;
    let output_group = first_output_group + tile;
    let packed_index =
      (output_group * parameters.input_groups + input_group) * 4u + input_lane;
    weight_cache[cache_index] = weights[packed_index];
    cache_index += 128u;
  }
  workgroupBarrier();

  let frame = local_id.x;
  if (frame < parameters.frames && batch < parameters.batch_size) {
${n}
    let batch_channel_base = batch * parameters.input_storage_channels;
    for (var input_group = 0u; input_group < parameters.input_groups; input_group += 1u) {
      let channel_base = input_group * 4u;
      let input_index =
        parameters.input_offset +
        ((batch_channel_base + channel_base) * parameters.frames + frame);
      let scale = affine[input_group * 2u];
      let shift = affine[input_group * 2u + 1u];
      let activated_0 = max(f16(f32(arena[input_index]) * scale[0] + shift[0]), f16(0.0));
      let activated_1 = max(f16(f32(arena[input_index + parameters.frames]) * scale[1] + shift[1]), f16(0.0));
      let activated_2 = max(f16(f32(arena[input_index + 2u * parameters.frames]) * scale[2] + shift[2]), f16(0.0));
      let activated_3 = max(f16(f32(arena[input_index + 3u * parameters.frames]) * scale[3] + shift[3]), f16(0.0));
${s}
    }
${i}
  }
}
`}function Lc(a,e=Ga){const r=e==="float16"?"f16":"f32",n=e==="float16"?"accumulator":"vec4<f16>(accumulator)",s=Array.from({length:a},(u,c)=>Qi("  ",c,e)).join(`
`),i=Array.from({length:a},(u,c)=>{const l=`${c}u * 512u + cache_channel_base`;return qi(c,l,e)}).join(`
`),o=Array.from({length:a},(u,c)=>`    store_output(first_output_group + ${c}u, batch, frame, finish_output(accumulator_${c}));`).join(`
`);return`
enable f16;

struct Parameters {
  input_offset: u32,
  output_offset: u32,
  batch_size: u32,
  input_channels: u32,
  output_channels: u32,
  frames: u32,
  input_groups: u32,
  output_groups: u32,
  input_storage_channels: u32,
  output_storage_channels: u32,
  output_relu: u32,
  r0: u32, r1: u32, r2: u32, r3: u32, r4: u32,
  r5: u32, r6: u32, r7: u32, r8: u32,
}

@group(0) @binding(0) var<storage, read_write> arena: array<f16>;
@group(0) @binding(1) var<storage, read> weights: array<vec4<f16>>;
@group(0) @binding(2) var<storage, read> biases: array<vec4<f16>>;
@group(0) @binding(3) var<storage, read> affine: array<vec4<f32>>;
@group(0) @binding(4) var<uniform> parameters: Parameters;
var<workgroup> weight_cache: array<vec4<f16>, ${512*a}>;

fn finish_output(accumulator: vec4<${r}>) -> vec4<f16> {
  var rounded = ${n};
  if (parameters.output_relu != 0u) {
    rounded = max(rounded, vec4<f16>(f16(0.0)));
  }
  return rounded;
}

fn store_output(output_group: u32, batch: u32, frame: u32, value: vec4<f16>) {
  let output_channel = output_group * 4u;
  let base =
    parameters.output_offset +
    ((batch * parameters.output_storage_channels + output_channel) * parameters.frames + frame);
  arena[base] = value[0];
  arena[base + parameters.frames] = value[1];
  arena[base + 2u * parameters.frames] = value[2];
  arena[base + 3u * parameters.frames] = value[3];
}

@compute @workgroup_size(128)
fn main(
  @builtin(local_invocation_id) local_id: vec3<u32>,
  @builtin(workgroup_id) group: vec3<u32>,
) {
  let first_output_group = group.x * ${a}u;
  let batch = group.y;
  let frame = local_id.x;
  let frame_active = frame < parameters.frames && batch < parameters.batch_size;
${s}
  let batch_channel_base = batch * parameters.input_storage_channels;
  var chunk_start = 0u;
  loop {
    let chunk_end = min(chunk_start + 512u, parameters.input_channels);
    let chunk_channels = chunk_end - chunk_start;
    var cache_index = local_id.x;
    while (cache_index < ${512*a}u) {
      let tile = cache_index / 512u;
      let chunk_channel = cache_index - tile * 512u;
      if (chunk_channel < chunk_channels) {
        let input_channel = chunk_start + chunk_channel;
        let input_group = input_channel / 4u;
        let input_lane = input_channel & 3u;
        let output_group = first_output_group + tile;
        let packed_index =
          (output_group * parameters.input_groups + input_group) * 4u + input_lane;
        weight_cache[cache_index] = weights[packed_index];
      }
      cache_index += 128u;
    }
    workgroupBarrier();

    if (frame_active) {
      let first_input_group = chunk_start / 4u;
      let end_input_group = chunk_end / 4u;
      for (var input_group = first_input_group; input_group < end_input_group; input_group += 1u) {
        let channel_base = input_group * 4u;
        let cache_channel_base = channel_base - chunk_start;
        let input_index =
          parameters.input_offset +
          ((batch_channel_base + channel_base) * parameters.frames + frame);
        let scale = affine[input_group * 2u];
        let shift = affine[input_group * 2u + 1u];
        let activated_0 = max(f16(f32(arena[input_index]) * scale[0] + shift[0]), f16(0.0));
        let activated_1 = max(f16(f32(arena[input_index + parameters.frames]) * scale[1] + shift[1]), f16(0.0));
        let activated_2 = max(f16(f32(arena[input_index + 2u * parameters.frames]) * scale[2] + shift[2]), f16(0.0));
        let activated_3 = max(f16(f32(arena[input_index + 3u * parameters.frames]) * scale[3] + shift[3]), f16(0.0));
${i}
      }
    }
    if (chunk_end == parameters.input_channels) { break; }
    workgroupBarrier();
    chunk_start = chunk_end;
  }
  if (frame_active) {
${o}
  }
}
`}class dn{constructor(e,t,r,n,s,i,o){this.gpuPackage=e,this.arena=t,this.packedConvolution=r,this.denseCam=n,this.fcm=s,this.finalStatsDense=i,this.pointwiseTransit=o,this.storageDtype=e.metadata.contract.internalDtype,this.storageBytesPerElement=te(this.storageDtype),this.gpuBytes={weights:e.metadata.binary.byteLength,activationArena:t.byteLength,total:e.metadata.binary.byteLength+t.byteLength}}gpuPackage;arena;packedConvolution;denseCam;fcm;finalStatsDense;pointwiseTransit;gpuBytes;storageDtype;storageBytesPerElement;destroyed=!1;static async create(e,t,r={}){const n=await Zr.load(e,t,r);let s;try{if(r.storageDtype!==void 0&&n.metadata.contract.internalDtype!==r.storageDtype)throw new Error(`CAM++ requested ${r.storageDtype} storage but package is ${n.metadata.contract.internalDtype}`);s=new _u(e,r.activationArenaBytes??n.metadata.memory.activationArenaBytes);const i=n.metadata.contract.internalDtype,[o,u,c,l,f]=await Promise.all([cn.create(e,n,s,r.packedBctConvVariant??un),tn.create(e,n,s),ln.create(e,n,s,r.fcmVariant??Lr,r.fcmAccumulation??(i==="float32"?"float32":Jt)),fn.create(e,n,s),hn.create(e,n,s,r.pointwiseTransitVariant,r.pointwiseTransitAccumulation??(i==="float32"?"float32":Ga))]);return new dn(n,s,o,u,c,l,f)}catch(i){throw s?.destroy(),n.destroy(),i}}createTdnnDispatch(e,t,r){return this.assertAlive(),this.packedConvolution.createDispatch({label:"senko-campplus-initial-tdnn",convolution:this.gpuPackage.metadata.fusedProgram.tdnn,input:e,output:t,batchSize:r,inputChannels:320,inputFrames:150,outputFrames:75,stride:2,dilation:1,padLeft:2,padRight:2,outputRelu:!0})}createTransitDispatch(e,t,r,n,s=75){this.assertAlive();const i=this.gpuPackage.metadata.fusedProgram.transits[e];if(i===void 0)throw new RangeError(`Invalid CAM++ transit ${e}`);const o=this.gpuPackage.section(i.pointwise.weight),u=o.logicalShape[0];return this.pointwiseTransit.createDispatch({label:`senko-campplus-${i.id}`,convolution:i.pointwise,preactivationAffine:i.preactivationAffine,input:t,output:r,batchSize:n,inputChannels:o.logicalShape[1],outputChannels:u,frames:s,inputStorageChannels:o.logicalShape[1],outputStorageChannels:u,outputRelu:i.epilogue==="relu"})}createPackedConvolution(e){return this.assertAlive(),this.packedConvolution.createDispatch(e)}destroy(){this.destroyed||(this.destroyed=!0,this.arena.destroy(),this.gpuPackage.destroy())}assertAlive(){if(this.destroyed)throw new Error("Raw CAM++ runtime has been destroyed")}}const Ie=150,Dr=80,Y=75,ne=1024,da=512,xe=128,Tc=32,Rr=192,wt=2,Dc=7680,Rc={production:{fcmAccumulation:"float16",denseBottleneckAccumulation:"float16",pointwiseTransitAccumulation:"float16"},"float32-baseline":{fcmAccumulation:"float32",denseBottleneckAccumulation:"float32",pointwiseTransitAccumulation:"float32"}},pa={rowsPerLane:2,channelsPerSubgroup:16,subgroupsPerWorkgroup:8,accumulation:"float16"},Hi={bottleneck:{...pa,variant:"subgroup-broadcast"},transit:{...pa,variant:"subgroup-broadcast"},tdnn:{...pa,subgroupsPerWorkgroup:4,accumulation:"float32"},fcm:{rowsPerLane:4,channelsPerSubgroup:16,subgroupsPerWorkgroup:1,accumulation:"float16",variant:"strip"},localCam:{...pa,rowsPerLane:1,channelsPerSubgroup:8,subgroupsPerWorkgroup:4,accumulation:"float32"}};({...Hi});const ga=[{label:"fcm",firstDispatch:0,lastDispatch:9},{label:"tdnn",firstDispatch:10,lastDispatch:10},{label:"block1",firstDispatch:11,lastDispatch:34},{label:"transit1",firstDispatch:35,lastDispatch:35},{label:"block2",firstDispatch:36,lastDispatch:83},{label:"transit2",firstDispatch:84,lastDispatch:84},{label:"block3",firstDispatch:85,lastDispatch:116},{label:"transit3",firstDispatch:117,lastDispatch:117},{label:"final",firstDispatch:118,lastDispatch:118}],Ic={4:7372800,8:12902400,16:25190400,32:49152e3,64:98304e3};function ji(a,e="float16"){const t=te(e),r=vt(a,80,t)+vt(a,40,t)+vt(a,40,t),n=a*ne*Y*t,s=a*xe*Y*t,i=a*xe*t,o=n*2+s+i,u=Math.max(r,o),c=Ic[a]*(t/2);if(c<u)throw new Error(`CAM++ B${a} arena plan is ${c} bytes; graph lifetimes require ${u}`);return{activationArenaBytes:c,minimumActivationArenaBytes:u,fcmPeakBytes:r,denseBackbonePeakBytes:o}}function Uc(a,e="float16"){const t=ji(a,e).activationArenaBytes,r=a*Ie*Dr*4,n=a*Rr*4,s=n*wt;return{activationArena:t,input:r,output:n,readback:s,total:t+r+n+s}}class pn{constructor(e,t,r,n,s,i,o,u,c,l){if(this.device=e,this.foundation=t,this.batchSize=r,this.schedule=n,this.inputBuffer=s,this.outputBuffer=i,o.length!==wt)throw new Error(`CAM++ graph requires ${wt} readback slots`);this.readbackSlots=o,this.dispatchCount=n.all.length,this.pointwiseKernel=n.pointwiseKernel,this.fcmKernel=n.fcmKernel,this.fcmVariant=t.fcm.variant,this.denseBottleneckVariant=u,this.tdnnVariant=t.packedConvolution.variant,this.pointwiseTransitVariant=t.pointwiseTransit.variant,this.numericVariant=c,this.storageDtype=t.storageDtype,this.fcmAccumulation=t.fcm.accumulation,this.denseBottleneckAccumulation=l,this.pointwiseTransitAccumulation=t.pointwiseTransit.accumulation;const f=Uc(r,t.storageDtype),d=o.reduce((A,m)=>A+(m.queryResolve?.size??0)+(m.queryReadback?.size??0),0),p=n.all.reduce((A,m)=>A+m.gpuBufferBytes,0),h=n.convGemmWeights?.byteLength??0,g=t.gpuBytes.total+f.input+f.output+f.readback+d;this.gpuBytes={weights:t.gpuBytes.weights,activationArena:t.gpuBytes.activationArena,input:f.input,output:f.output,readback:f.readback,timestampBuffers:d,dispatchUniforms:p,convGemmWeights:h,total:g+p+h,baselineTotal:g+Dc}}device;foundation;batchSize;schedule;inputBuffer;outputBuffer;gpuBytes;dispatchCount;pointwiseKernel;fcmKernel;fcmVariant;denseBottleneckVariant;tdnnVariant;pointwiseTransitVariant;numericVariant;storageDtype;fcmAccumulation;denseBottleneckAccumulation;pointwiseTransitAccumulation;readbackSlots;destroyed=!1;static async create(e,t,r={}){const n=r.batchSize??32,s=r.storageDtype??"float16",i=ji(n,s),o=s==="float32"?"float32-baseline":r.numericVariant??"production",u=Rc[o],c=r.denseBottleneckVariant??Sr,l={...Di(c),accumulation:u.denseBottleneckAccumulation},f=r.tdnnVariant??un,d={activationArenaBytes:i.activationArenaBytes,storageDtype:s,...r.fetch===void 0?{}:{fetch:r.fetch},...r.onProgress===void 0?{}:{onProgress:r.onProgress},...r.fcmVariant===void 0?{}:{fcmVariant:r.fcmVariant},fcmAccumulation:u.fcmAccumulation,pointwiseTransitAccumulation:u.pointwiseTransitAccumulation,packedBctConvVariant:f,...r.pointwiseTransitVariant===void 0?{}:{pointwiseTransitVariant:r.pointwiseTransitVariant}},p=await dn.create(e,t,d);let h,g;const A=[];let m;try{const _=p.gpuPackage.metadata.memory.tradeoffs.find(v=>v.frontendMicrobatch===n);if(_!==void 0&&_.activationArenaBytes!==i.activationArenaBytes)throw new Error(`Packed CAM++ metadata has the wrong B${n} arena plan`);if(_===void 0&&n!==64)throw new Error(`Packed CAM++ metadata is missing the B${n} arena plan`);if(_===void 0&&p.gpuPackage.metadata.contract.inputShape[0]!==32)throw new Error("B64 requires the checked B32 batch-independent package");const w=n*Ie*Dr*4,b=n*Rr*4;h=e.createBuffer({label:`senko-campplus-b${n}-features`,size:w,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST}),g=e.createBuffer({label:`senko-campplus-b${n}-embeddings`,size:b,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC});for(let v=0;v<wt;v+=1)A.push(Nc(e,n,v,b,e.features.has("timestamp-query")));await p.denseCam.prepareBottleneckVariant(l.accumulation,l.outputTile,l.workgroupSize,l.weightSource);const y=r.convGemm??Hi,E=y===!1||s!=="float16"?void 0:await zc(e,p,y);if(m=Oc(p,n,h,g,l,E),E===void 0&&m.all.length!==119)throw new Error(`CAM++ static schedule has ${m.all.length} dispatches, expected 119`);return new pn(e,p,n,m,h,g,A,c,o,l.accumulation)}catch(_){throw m?.all.forEach(w=>w.destroy()),m?.convGemmWeights?.destroy(),A.forEach(bs),g?.destroy(),h?.destroy(),p.destroy(),_}}upload(e){this.assertAlive();const t=this.batchSize*Ie*Dr;if(e.length!==t)throw new RangeError(`CAM++ B${this.batchSize} expects ${t} FP32 features`);this.device.queue.writeBuffer(this.inputBuffer,0,e)}encode(e,t=!1,r){this.assertAlive();const n=e.beginComputePass({label:`senko-campplus-b${this.batchSize}-graph`,...t&&r!==void 0?{timestampWrites:{querySet:r,beginningOfPassWriteIndex:0,endOfPassWriteIndex:1}}:{}});for(const s of this.schedule.all)s.record(n);n.end()}async run(e,t={}){this.assertAlive();const r=this.readbackSlots.find(n=>!n.inUse);if(r===void 0)throw new Error(`CAM++ allows at most ${wt} concurrent runs`);r.inUse=!0;try{const n=t.timestamps===!0&&r.querySet!==void 0;this.upload(e);const s=this.device.createCommandEncoder({label:`senko-campplus-b${this.batchSize}-full-graph`});this.encode(s,n,r.querySet);const i=this.batchSize*Rr*4;s.copyBufferToBuffer(this.outputBuffer,0,r.embeddings,0,i),n&&r.querySet!==void 0&&r.queryResolve!==void 0&&r.queryReadback!==void 0&&(s.resolveQuerySet(r.querySet,0,2,r.queryResolve,0),s.copyBufferToBuffer(r.queryResolve,0,r.queryReadback,0,16));const o=performance.now();this.device.queue.submit([s.finish()]),await Promise.all([r.embeddings.mapAsync(GPUMapMode.READ),n?r.queryReadback.mapAsync(GPUMapMode.READ):void 0]);const u=performance.now()-o,c=new Float32Array(r.embeddings.getMappedRange()).slice();let l;if(n){const f=new BigUint64Array(r.queryReadback.getMappedRange());l=Number(f[1]-f[0])/1e6}return l===void 0?{embeddings:c,wallMs:u}:{embeddings:c,wallMs:u,gpuMs:l}}finally{Ra(r.embeddings),r.queryReadback!==void 0&&Ra(r.queryReadback),r.inUse=!1}}async profile(e){if(this.assertAlive(),this.assertNoActiveRuns("profile"),!this.device.features.has("timestamp-query"))throw new Error("CAM++ group profiling requires timestamp-query");const t=ga.length*2,r=t*8,n=this.device.createQuerySet({type:"timestamp",count:t}),s=this.device.createBuffer({label:"senko-campplus-profile-resolve",size:r,usage:GPUBufferUsage.QUERY_RESOLVE|GPUBufferUsage.COPY_SRC}),i=this.device.createBuffer({label:"senko-campplus-profile-readback",size:r,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});try{this.upload(e);const o=this.device.createCommandEncoder({label:`senko-campplus-b${this.batchSize}-profile`});for(let d=0;d<this.schedule.all.length;d+=1){const p=ga.findIndex(_=>d>=_.firstDispatch&&d<=_.lastDispatch);if(p<0)throw new Error(`CAM++ dispatch ${d} has no profile group`);const h=ga[p],g=d===h.firstDispatch?p*2:void 0,A=d===h.lastDispatch?p*2+1:void 0,m=g===void 0&&A===void 0?void 0:{querySet:n,...g===void 0?{}:{beginningOfPassWriteIndex:g},...A===void 0?{}:{endOfPassWriteIndex:A}};this.schedule.all[d].encode(o,m)}o.resolveQuerySet(n,0,t,s,0),o.copyBufferToBuffer(s,0,i,0,r);const u=performance.now();this.device.queue.submit([o.finish()]),await i.mapAsync(GPUMapMode.READ);const c=performance.now()-u,l=new BigUint64Array(i.getMappedRange()),f=ga.map((d,p)=>({label:d.label,gpuMs:Number(l[p*2+1]-l[p*2])/1e6}));return i.unmap(),{wallMs:c,groups:f,transientGpuBufferBytes:r*2}}finally{i.mapState==="mapped"&&i.unmap(),i.destroy(),s.destroy(),n.destroy()}}destroy(){this.destroyed||(this.assertNoActiveRuns("destroy"),this.destroyed=!0,this.schedule.all.forEach(e=>e.destroy()),this.schedule.convGemmWeights?.destroy(),this.readbackSlots.forEach(bs),this.outputBuffer.destroy(),this.inputBuffer.destroy(),this.foundation.destroy())}assertAlive(){if(this.destroyed)throw new Error("Raw CAM++ graph has been destroyed")}assertNoActiveRuns(e){if(this.readbackSlots.some(t=>t.inUse))throw new Error(`Cannot ${e} CAM++ while inference is running`)}}function Nc(a,e,t,r,n){const s=a.createBuffer({label:`senko-campplus-b${e}-embedding-readback-${t}`,size:r,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});let i,o,u;try{return n&&(i=a.createQuerySet({type:"timestamp",count:2}),o=a.createBuffer({label:`senko-campplus-timestamp-resolve-${t}`,size:16,usage:GPUBufferUsage.QUERY_RESOLVE|GPUBufferUsage.COPY_SRC}),u=a.createBuffer({label:`senko-campplus-timestamp-readback-${t}`,size:16,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})),{embeddings:s,...i===void 0?{}:{querySet:i},...o===void 0?{}:{queryResolve:o},...u===void 0?{}:{queryReadback:u},inUse:!1}}catch(c){throw u?.destroy(),o?.destroy(),i?.destroy(),s.destroy(),c}}function bs(a){Ra(a.embeddings),a.queryReadback!==void 0&&Ra(a.queryReadback),a.queryReadback?.destroy(),a.queryResolve?.destroy(),a.querySet?.destroy(),a.embeddings.destroy()}const ur={tapsY:1,tapsT:1,strideY:1,strideT:1,dilationT:1,padY:0,padT:0,residual:"none",residualStrideY:1};async function Fc(a,e){return!Object.values(e).some(r=>r?.variant==="subgroup-broadcast")||await Ui(a)?e:Object.fromEntries(Object.entries(e).map(([r,n])=>[r,n?.variant==="subgroup-broadcast"?{...n,variant:"staged"}:n]))}async function zc(a,e,t){const r=await Fc(a,t),n=e.gpuPackage.metadata.fusedProgram,s=m=>e.gpuPackage.section(m),i=[...r.bottleneck?n.blocks.flatMap(m=>m.layers.map(_=>s(_.bottleneck.weight))):[],...r.transit?n.transits.map(m=>s(m.pointwise.weight)):[],...r.tdnn?[s(n.tdnn.weight)]:[],...r.fcm?n.headConvolutions.slice(1).map(m=>s(m.weight)):[],...r.localCam?n.blocks.flatMap(m=>m.layers.map(_=>s(_.local.weight))):[]],o=await sn.create(a,e.gpuPackage.weightsBuffer,i),u=new Ju(a,e.arena,e.gpuPackage.weightsBuffer,o),c=(m,_)=>({...ur,...m,inputBatchNormRelu:!0,outputRelu:_}),l=[],f=r.bottleneck&&c(r.bottleneck,!0);f&&l.push(f);const d=r.transit?n.transits.map(m=>c(r.transit,m.epilogue==="relu")):void 0;d&&l.push(...d);const p=r.tdnn&&{...ur,...r.tdnn,tapsT:5,strideT:2,padT:2,inputBatchNormRelu:!1,outputRelu:!0};p&&l.push(p);const h=r.fcm===void 0?void 0:(m,_)=>({...r.fcm,tapsY:3,tapsT:3,strideY:_,strideT:1,dilationT:1,padY:1,padT:1,inputBatchNormRelu:!1,residual:m,residualStrideY:m==="learned"?2:1,outputRelu:!0});if(h&&l.push(h("none",2),h("none",1),h("learned",1),h("identity",1)),!!r.localCam!=!!r.bottleneck)throw new Error("The conv-GEMM bottleneck and local CAM must be enabled together");const g=r.localCam===void 0?void 0:m=>({...ur,...r.localCam,tapsT:3,dilationT:m,padT:m,inputBatchNormRelu:!1,outputRelu:!1,gate:!0});if(g){const m=new Set(n.blocks.flatMap(_=>_.layers.map(w=>w.localDilation)));l.push(...[...m].map(_=>g(_)))}const[A]=await Promise.all([r.localCam?on.create(a,e.arena,e.gpuPackage.weightsBuffer,Y):void 0,...l.map(m=>u.prepare(m))]);return{kernels:u,pointwiseKernel:f===void 0?"baseline":f.variant??"staged",fcmKernel:r.fcm===void 0?"baseline":r.fcm.variant??"staged",...A?{context:A}:{},...g?{localCam:g}:{},...f?{bottleneck:f}:{},...d?{transits:d}:{},...p?{tdnn:p}:{},...h?{fcm:h}:{}}}function ze(a,e){return{slice:a,channels:32,batchStride:32*e*Ie,channelStride:e*Ie,freq:e,frames:Ie}}function Oc(a,e,t,r,n,s){const i=a.arena,o=a.gpuPackage.metadata.fusedProgram.headConvolutions;if(o.length!==12)throw new Error("CAM++ FCM metadata must contain 12 convolutions");const u=a.storageBytesPerElement,c=Oe(i,"fcm-a-f80",0,e,80,u),l=Oe(i,"fcm-a-f40",0,e,40,u),f=Oe(i,"fcm-a-f20",0,e,20,u),d=Oe(i,"fcm-a-f10",0,e,10,u),p=vt(e,80,u),h=Oe(i,"fcm-b-f40",p,e,40,u),g=Oe(i,"fcm-b-f20",p,e,20,u),A=p+vt(e,40,u),m=Oe(i,"fcm-c-f40",A,e,40,u),_=Oe(i,"fcm-c-f20",A,e,20,u),w=[];w.push(a.fcm.createFirstDispatch({label:"senko-campplus-fcm-conv1",convolution:o[0],input:t,output:c,batchSize:e}),a.fcm.createConvDispatch({label:"senko-campplus-fcm-layer1-0-conv1",convolution:o[1],input:c,inputFreq:80,output:h,outputFreq:40,strideFreq:2,batchSize:e,residual:{kind:"none"},outputRelu:!0}),a.fcm.createConvDispatch({label:"senko-campplus-fcm-layer1-0-conv2-shortcut",convolution:o[2],input:h,inputFreq:40,output:m,outputFreq:40,strideFreq:1,batchSize:e,residual:{kind:"learned",input:c,inputFreq:80,strideFreq:2,convolution:o[3]},outputRelu:!0}),a.fcm.createConvDispatch({label:"senko-campplus-fcm-layer1-1-conv1",convolution:o[4],input:m,inputFreq:40,output:l,outputFreq:40,strideFreq:1,batchSize:e,residual:{kind:"none"},outputRelu:!0}),a.fcm.createConvDispatch({label:"senko-campplus-fcm-layer1-1-conv2-residual",convolution:o[5],input:l,inputFreq:40,output:h,outputFreq:40,strideFreq:1,batchSize:e,residual:{kind:"identity",input:m},outputRelu:!0}),a.fcm.createConvDispatch({label:"senko-campplus-fcm-layer2-0-conv1",convolution:o[6],input:h,inputFreq:40,output:f,outputFreq:20,strideFreq:2,batchSize:e,residual:{kind:"none"},outputRelu:!0}),a.fcm.createConvDispatch({label:"senko-campplus-fcm-layer2-0-conv2-shortcut",convolution:o[7],input:f,inputFreq:20,output:_,outputFreq:20,strideFreq:1,batchSize:e,residual:{kind:"learned",input:h,inputFreq:40,strideFreq:2,convolution:o[8]},outputRelu:!0}),a.fcm.createConvDispatch({label:"senko-campplus-fcm-layer2-1-conv1",convolution:o[9],input:_,inputFreq:20,output:f,outputFreq:20,strideFreq:1,batchSize:e,residual:{kind:"none"},outputRelu:!0}),a.fcm.createConvDispatch({label:"senko-campplus-fcm-layer2-1-conv2-residual",convolution:o[10],input:f,inputFreq:20,output:g,outputFreq:20,strideFreq:1,batchSize:e,residual:{kind:"identity",input:_},outputRelu:!0}),a.fcm.createConvDispatch({label:"senko-campplus-fcm-conv2",convolution:o[11],input:g,inputFreq:20,output:d,outputFreq:10,strideFreq:2,batchSize:e,residual:{kind:"none"},outputRelu:!0}));const b=e*ne*Y*u,y=i.slice("dense-slab-a",0,b),E=i.slice("dense-slab-b",b,b),v=b*2,P=e*xe*Y*u,k=i.slice("dense-bottleneck-scratch",v,P),S=v+P,C=i.slice("dense-doubled-mean",S,e*xe*u);let L=w.slice(1);if(s?.fcm){const N=s.fcm,ae=_e=>a.gpuPackage.section(o[_e].weight),q=_e=>a.gpuPackage.section(o[_e].bias),M=(_e,Be,ct,Qa,St,Ae)=>{const na=Ae===void 0?"none":Ae.shortcut===void 0?"identity":"learned";return s.kernels.createDispatch(N(na,St),{label:`senko-campplus-${_e}`,input:ct,output:Qa,batchSize:e,weight:s.kernels.weights.slice(ae(Be)),bias:q(Be),...Ae===void 0?{}:{residual:Ae.tensor},...Ae?.shortcut===void 0?{}:{residualWeight:s.kernels.weights.slice(ae(Ae.shortcut)),residualBias:q(Ae.shortcut)}})},Q=ze(c,80),W=ze(h,40),ge=ze(m,40),K=ze(l,40),x=ze(f,20),me=ze(_,20),Ue=ze(g,20),oe=ze(d,10);L=[M("fcm-layer1-0-conv1",1,Q,W,2),M("fcm-layer1-0-conv2-shortcut",2,W,ge,1,{tensor:Q,shortcut:3}),M("fcm-layer1-1-conv1",4,ge,K,1),M("fcm-layer1-1-conv2-residual",5,K,W,1,{tensor:ge}),M("fcm-layer2-0-conv1",6,W,x,2),M("fcm-layer2-0-conv2-shortcut",7,x,me,1,{tensor:W,shortcut:8}),M("fcm-layer2-1-conv1",9,me,x,1),M("fcm-layer2-1-conv2-residual",10,x,Ue,1,{tensor:me}),M("fcm-conv2",11,Ue,oe,2)],w.slice(1).forEach(_e=>_e.destroy())}const z=[...L],pe=a.gpuPackage.metadata.fusedProgram.tdnn,R=s?.tdnn?s.kernels.createDispatch(s.tdnn,{label:"senko-campplus-initial-tdnn",input:Fe(d,320,320,Ie),output:Fe(E,xe,ne,Y),batchSize:e,weight:s.kernels.weights.slice(a.gpuPackage.section(pe.weight)),bias:a.gpuPackage.section(pe.bias)}):a.createPackedConvolution({label:"senko-campplus-initial-tdnn",convolution:a.gpuPackage.metadata.fusedProgram.tdnn,input:d,output:E,batchSize:e,inputChannels:320,inputFrames:Ie,outputFrames:Y,stride:2,dilation:1,padLeft:2,padRight:2,outputRelu:!0,outputStorageChannels:ne});z.push(R);let T=E;for(let N=0;N<3;N+=1){const ae=a.gpuPackage.metadata.fusedProgram.blocks[N];if(ae===void 0)throw new Error(`CAM++ metadata is missing dense block ${N+1}`);for(const x of ae.layers){if(s?.bottleneck){z.push(s.kernels.createDispatch(s.bottleneck,{label:`senko-campplus-${x.id}-bottleneck`,input:Fe(T,x.inputChannels,ne,Y),output:Fe(k,xe,xe,Y),batchSize:e,weight:s.kernels.weights.slice(a.gpuPackage.section(x.bottleneck.weight)),bias:a.gpuPackage.section(x.bottleneck.bias),affine:a.gpuPackage.section(x.preactivationAffine)}));{if(s.localCam===void 0||s.context===void 0)throw new Error("The conv-GEMM bottleneck requires the conv-GEMM local CAM");const me=C,Ue=T.byteOffset+x.appendChannel*Y*u;z.push(s.context.createDispatch({label:`senko-campplus-${x.id}-cam-context`,scratch:k,gate:me,batchSize:e,attention1Weight:a.gpuPackage.section(x.attention1.weight),attention1Bias:a.gpuPackage.section(x.attention1.bias),attention2Weight:a.gpuPackage.section(x.attention2.weight),attention2Bias:a.gpuPackage.section(x.attention2.bias)}),s.kernels.createDispatch(s.localCam(x.localDilation),{label:`senko-campplus-${x.id}-local-cam`,input:Fe(k,xe,xe,Y),output:Fe({label:`${x.id}-append`,byteOffset:Ue,byteLength:T.byteLength-(Ue-T.byteOffset)},Tc,ne,Y),batchSize:e,weight:s.kernels.weights.slice(a.gpuPackage.section(x.local.weight)),bias:a.gpuPackage.section(x.local.bias),gate:me}));continue}}z.push(a.denseCam.createBottleneckDispatch({label:`senko-campplus-${x.id}-bottleneck`,layer:x,slab:T,slabChannels:ne,scratch:k,doubledMean:C,batchSize:e,...n}),a.denseCam.createLocalCamDispatch({label:`senko-campplus-${x.id}-local-cam`,layer:x,slab:T,slabChannels:ne,scratch:k,doubledMean:C,batchSize:e}))}const q=a.gpuPackage.metadata.fusedProgram.transits[N];if(q===void 0)throw new Error(`CAM++ metadata is missing transit ${N+1}`);const M=a.gpuPackage.section(q.pointwise.weight),Q=M.logicalShape[0],W=M.logicalShape[1],ge=N===0?256:da;if(Q!==ge)throw new Error(`${q.id} has ${Q} outputs, expected ${ge}`);const K=T===y?E:y;z.push(s?.transits?s.kernels.createDispatch(s.transits[N],{label:`senko-campplus-${q.id}`,input:Fe(T,W,ne,Y),output:Fe(K,Q,N===2?da:ne,Y),batchSize:e,weight:s.kernels.weights.slice(M),bias:a.gpuPackage.section(q.pointwise.bias),affine:a.gpuPackage.section(q.preactivationAffine)}):a.pointwiseTransit.createDispatch({label:`senko-campplus-${q.id}`,convolution:q.pointwise,preactivationAffine:q.preactivationAffine,input:T,output:K,batchSize:e,inputChannels:W,outputChannels:Q,frames:Y,outputRelu:q.epilogue==="relu",inputStorageChannels:ne,outputStorageChannels:N===2?da:ne})),T=K}const I=a.finalStatsDense.createDispatch({label:"senko-campplus-final-stats-dense",input:T,inputStorageChannels:da,batchSize:e,dense:a.gpuPackage.metadata.fusedProgram.finalDense,outputAffine:a.gpuPackage.metadata.fusedProgram.finalOutputAffine,output:r}),O=[w[0],...z,I];return{first:w[0],middle:z,final:I,all:O,pointwiseKernel:s?.pointwiseKernel??"baseline",fcmKernel:s?.fcmKernel??"baseline",...s===void 0?{}:{convGemmWeights:s.kernels.weights}}}function vt(a,e,t){return a*32*e*Ie*t}function Ra(a){a.mapState==="mapped"&&a.unmap()}function Oe(a,e,t,r,n,s){return a.slice(e,t,vt(r,n,s))}class gn{constructor(e,t,r){this.batchSize=e,this.device=t,this.graph=r,this.gpuBufferBytes=r.gpuBytes}batchSize;device;graph;frames=150;featureDim=80;embeddingDim=192;maxInFlightRuns=wt;gpuBufferBytes;activeRuns=0;released=!1;static async create(e,t,r,n=fetch){r?.(`Loading direct WebGPU CAM++ B${t.batchSize}`);let s;try{s=await pn.create(e,t.metadata.url,{batchSize:t.batchSize,storageDtype:t.precision,fetch:Gc(t.metadata,n)});const i=s.foundation.gpuPackage.metadata.binary,o=new URL(s.foundation.gpuPackage.binaryUrl,globalThis.location?.href??"http://localhost/").href,u=new URL(t.weights.url,globalThis.location?.href??"http://localhost/").href;if(o!==u||i.byteLength!==t.weights.byteLength||i.sha256.toLowerCase()!==t.weights.sha256?.toLowerCase())throw new Error("Direct WebGPU CAM++ binary does not match the pinned manifest");if(s.gpuBytes.baselineTotal!==t.explicitGpuBufferBytes)throw new Error(`Direct WebGPU CAM++ owns ${s.gpuBytes.baselineTotal} baseline GPUBuffer bytes; manifest declares ${t.explicitGpuBufferBytes}`);const c=new gn(t.batchSize,e,s);return r?.("Direct WebGPU CAM++ ready"),c}catch(i){throw s?.destroy(),i}}async run(e){if(this.released)throw new Error("Direct WebGPU CAM++ has been released");if(this.activeRuns>=this.maxInFlightRuns)throw new Error(`Direct WebGPU CAM++ allows at most ${this.maxInFlightRuns} concurrent runs`);if(!(e.buffer instanceof ArrayBuffer))throw new Error("Direct WebGPU CAM++ requires ArrayBuffer-backed features");this.activeRuns+=1;try{return(await this.graph.run(e)).embeddings}finally{this.activeRuns-=1}}async release(){if(!this.released){if(this.activeRuns>0)throw new Error("Cannot release CAM++ while inference is running");this.released=!0,await this.device.queue.onSubmittedWorkDone(),this.graph.destroy()}}}function Gc(a,e){const t=new URL(a.url,globalThis.location?.href??"http://localhost/").href;return async(r,n)=>{const s=await e(r,n),i=new URL(r instanceof Request?r.url:r.toString(),globalThis.location?.href??"http://localhost/").href;if(!s.ok||i!==t)return s;const o=await s.arrayBuffer();if(o.byteLength!==a.byteLength)throw o.byteLength<a.byteLength?Bt(a.url,o.byteLength,a.byteLength):new Error(`Direct WebGPU CAM++ metadata has ${o.byteLength} bytes; expected ${a.byteLength}`);const u=Wc(await crypto.subtle.digest("SHA-256",o));if(u!==a.sha256.toLowerCase())throw new Error(`Direct WebGPU CAM++ metadata SHA-256 mismatch: ${u}`);return new Response(o,{status:s.status,statusText:s.statusText,headers:s.headers})}}function Wc(a){let e="";for(const t of new Uint8Array(a))e+=t.toString(16).padStart(2,"0");return e}const Ot=589,ye=128,Ia=256,Gt=4,Wt=2,ys=256,vs=4,qc="input-affine-tile8";function Qc(a){if(a!=="persistent")return a==="input-affine-tile4"?4:8}class mn{constructor(e,t,r,n,s,i,o,u,c,l,f,d,p){this.batchSize=e,this.recurrentPipeline=t,this.inputAffinePipeline=r,this.bindGroups=n,this.weightsBuffer=s,this.pingA=i,this.pingB=o,this.inputAffineScratch=u,this.inputAffineFrameTile=c,this.uniformBuffers=l,this.outputBuffer=o,this.bufferBytes=f,this.weightPrecision=d,this.variant=p}batchSize;recurrentPipeline;inputAffinePipeline;bindGroups;weightsBuffer;pingA;pingB;inputAffineScratch;inputAffineFrameTile;uniformBuffers;outputBuffer;bufferBytes;weightPrecision;variant;released=!1;static async create(e,t,r,n,s,i,o=fetch,u=qc){if(e.limits.maxComputeInvocationsPerWorkgroup<ys)throw new Error(`Persistent LSTM needs ${ys} workgroup lanes; adapter supports ${e.limits.maxComputeInvocationsPerWorkgroup}`);i?.("Fetching persistent LSTM package");const[c,l]=await Promise.all([ks(n,o),ks(s,o)]),f=jc(l,c.byteLength);if(f.weights.bytes!==c.byteLength||n.sha256!==void 0&&f.weights.sha256.toLowerCase()!==n.sha256.toLowerCase())throw new Error("Persistent LSTM metadata does not match the selected weight asset");if(Vc(await crypto.subtle.digest("SHA-256",c))!==f.weights.sha256.toLowerCase())throw new Error("Persistent LSTM package SHA-256 does not match its metadata");if(f.weightPrecision==="float16"&&!e.features.has("shader-f16"))throw new Error("FP16 persistent LSTM requires WebGPU shader-f16 support");i?.("Compiling persistent LSTM WebGPU kernel");const p=Qc(u),h=e.createShaderModule({label:`senko-pyannote-${u}-lstm-${f.weightPrecision}`,code:u==="persistent"?Kc(f.weightPrecision):Jc(f.weightPrecision)}),A=(await h.getCompilationInfo()).messages.filter(C=>C.type==="error");if(A.length>0)throw new Error(`Persistent LSTM WGSL failed: ${A.map(C=>C.message).join("; ")}`);const m=p!==void 0?e.createShaderModule({label:`senko-pyannote-${u}-${f.weightPrecision}`,code:Xc(f.weightPrecision,p)}):void 0;if(m!==void 0){const L=(await m.getCompilationInfo()).messages.filter(z=>z.type==="error");if(L.length>0)throw new Error(`Input-affine LSTM WGSL failed: ${L.map(z=>z.message).join("; ")}`)}const _=e.createBindGroupLayout({label:"senko-pyannote-persistent-lstm-bindings",entries:[{binding:0,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}},{binding:1,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}},{binding:2,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}},{binding:3,visibility:GPUShaderStage.COMPUTE,buffer:{type:"uniform"}}]}),w=e.createPipelineLayout({bindGroupLayouts:[_]}),[b,y]=await Promise.all([e.createComputePipelineAsync({label:`senko-pyannote-${u}-lstm`,layout:w,compute:{module:h,entryPoint:"main"}}),m===void 0?void 0:e.createComputePipelineAsync({label:`senko-pyannote-lstm-input-affine-tile${p}`,layout:w,compute:{module:m,entryPoint:"main"}})]);let E,v,P,k;const S=[];try{E=Es(e,"senko-pyannote-lstm-weights",new Uint8Array(c),GPUBufferUsage.STORAGE);const C=t*Ot*Ia*vs;v=e.createBuffer({label:"senko-pyannote-lstm-ping-a",size:C,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC}),P=e.createBuffer({label:"senko-pyannote-lstm-ping-b",size:C,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC}),p!==void 0&&(k=e.createBuffer({label:"senko-pyannote-lstm-input-affine-scratch",size:t*Ot*Wt*(4*ye)*vs,usage:GPUBufferUsage.STORAGE}));const L=[];for(let R=0;R<Gt;R+=1){const T=f.layers[R],I=Hc(T,R,f.weightElementBytes),O=Es(e,`senko-pyannote-lstm-layer-${R}`,new Uint8Array(I.buffer),GPUBufferUsage.UNIFORM);S.push(O);const N=R===0?r:R%2===1?v:P,ae=R%2===0?v:P,q=e.createBindGroup({label:`senko-pyannote-lstm-layer-${R}-recurrent`,layout:_,entries:[{binding:0,resource:{buffer:E}},{binding:1,resource:{buffer:k??N}},{binding:2,resource:{buffer:ae}},{binding:3,resource:{buffer:O}}]}),M=k===void 0?void 0:e.createBindGroup({label:`senko-pyannote-lstm-layer-${R}-input-affine`,layout:_,entries:[{binding:0,resource:{buffer:E}},{binding:1,resource:{buffer:N}},{binding:2,resource:{buffer:k}},{binding:3,resource:{buffer:O}}]});L.push({recurrent:q,...M===void 0?{}:{inputAffine:M}})}const z=S.reduce((R,T)=>R+T.size,0),pe={weights:E.size,recurrentPingA:v.size,recurrentPingB:P.size,inputAffineScratch:k?.size??0,layerUniforms:z,total:E.size+v.size+P.size+(k?.size??0)+z};return i?.("Persistent LSTM ready"),new mn(t,b,y,L,E,v,P,k,p,S,pe,f.weightPrecision,u)}catch(C){E?.destroy(),v?.destroy(),P?.destroy(),k?.destroy();for(const L of S)L.destroy();throw C}}encode(e){if(this.released)throw new Error("Persistent LSTM has been released");for(let t=0;t<Gt;t+=1)this.encodeLayer(e,t)}encodeLayer(e,t){if(this.released)throw new Error("Persistent LSTM has been released");if(this.bindGroups[t]===void 0)throw new RangeError(`Invalid LSTM layer ${t}`);this.inputAffinePipeline!==void 0&&this.encodeInputAffineLayer(e,t),this.encodeRecurrentLayer(e,t)}encodeInputAffineLayer(e,t){if(this.released)throw new Error("Persistent LSTM has been released");const r=this.inputAffinePipeline,n=this.bindGroups[t]?.inputAffine,s=this.inputAffineFrameTile;if(r===void 0||n===void 0||s===void 0)throw new Error("The persistent LSTM variant has no input-affine stage");const i=e.beginComputePass({label:`senko-pyannote-lstm-layer-${t}-input-affine`});i.setPipeline(r),i.setBindGroup(0,n),i.dispatchWorkgroups(this.batchSize,Wt,Math.ceil(Ot/s)),i.end()}encodeRecurrentLayer(e,t){if(this.released)throw new Error("Persistent LSTM has been released");const r=this.bindGroups[t]?.recurrent;if(r===void 0)throw new RangeError(`Invalid LSTM layer ${t}`);const n=e.beginComputePass({label:`senko-pyannote-persistent-lstm-layer-${t}`});n.setPipeline(this.recurrentPipeline),n.setBindGroup(0,r),n.dispatchWorkgroups(this.batchSize,Wt,1),n.end()}layerOutputBuffer(e){if(!Number.isInteger(e)||e<0||e>=Gt)throw new RangeError(`Invalid LSTM layer ${e}`);return e%2===0?this.pingA:this.pingB}release(){if(!this.released){this.released=!0,this.weightsBuffer.destroy(),this.pingA.destroy(),this.pingB.destroy(),this.inputAffineScratch?.destroy();for(const e of this.uniformBuffers)e.destroy()}}}function Es(a,e,t,r){const n=a.createBuffer({label:e,size:t.byteLength,usage:r,mappedAtCreation:!0});return new Uint8Array(n.getMappedRange()).set(t),n.unmap(),n}function Hc(a,e,t){if(a.layer!==e||a.output_size!==Ia||a.directions.length!==Wt)throw new Error(`Malformed persistent LSTM layer ${e}`);const r=a.directions[0],n=a.directions[1];if(r.direction!=="forward"||n.direction!=="reverse")throw new Error(`Persistent LSTM layer ${e} direction order is invalid`);return new Uint32Array([Ot,a.input_size,ht(r.tensors.matrix,t),ht(r.tensors.bias_ih,t),ht(r.tensors.bias_hh,t),ht(n.tensors.matrix,t),ht(n.tensors.bias_ih,t),ht(n.tensors.bias_hh,t)])}function ht(a,e){if(a.offset_bytes%256!==0||a.offset_bytes%e!==0)throw new Error(`Persistent LSTM tensor offset ${a.offset_bytes} is misaligned`);return a.offset_bytes/e}function Yi(a,e){const t=JSON.parse(new TextDecoder().decode(a));if(typeof t!="object"||t===null)throw new Error("Persistent LSTM metadata must be an object");const r=t;let n,s,i;if(r.version===2&&r.format==="senko-persistent-lstm-f32-gc4h"&&r.storage_dtype===void 0&&r.accumulator_dtype===void 0&&r.required_webgpu_features===void 0)n="float32",s=4,i="float32-le";else if(r.version===3&&r.format==="senko-persistent-lstm-f16-gc4h"&&r.storage_dtype==="float16"&&r.accumulator_dtype==="float32"&&Array.isArray(r.required_webgpu_features)&&r.required_webgpu_features.length===1&&r.required_webgpu_features[0]==="shader-f16")n="float16",s=2,i="float16-le";else throw new Error("Persistent LSTM precision contract is invalid");if(r.byte_order!=="little-endian"||r.alignment_bytes!==256||r.boundary_layout!=="batch,frame,feature"||r.frames!==Ot||r.num_layers!==Gt||r.bidirectional!==!0||r.hidden_size!==ye||!Array.isArray(r.gate_order)||r.gate_order.join(",")!=="input,forget,cell,output"||!Array.isArray(r.layers)||r.layers.length!==Gt||r.weights?.bytes!==e||typeof r.weights.file!="string"||r.weights.file.length===0||!/^[0-9a-f]{64}$/i.test(r.weights.sha256??""))throw new Error("Persistent LSTM metadata contract is invalid");let o=0;for(const[u,c]of r.layers.entries()){const l=u===0?60:Ia;if(typeof c!="object"||c===null||c.layer!==u||c.input_size!==l||c.output_size!==Ia||!Array.isArray(c.directions)||c.directions.length!==Wt)throw new Error(`Persistent LSTM layer ${u} shape is invalid`);for(const[f,d]of c.directions.entries()){const p=f===0?"forward":"reverse";if(typeof d!="object"||d===null||d.direction!==p||d.input_size!==l||d.hidden_size!==ye||!Array.isArray(d.gate_order)||d.gate_order.join(",")!=="input,forget,cell,output"||typeof d.tensors!="object"||d.tensors===null)throw new Error(`Persistent LSTM layer ${u} direction is invalid`);const h=l+ye,g=4*ye*h*s,A=4*ye*s,m=[g,A,A],_=[d.tensors.matrix,d.tensors.bias_ih,d.tensors.bias_hh];for(const[w,b]of _.entries()){const y=w===0?"gate-column4-hidden-input4":"row-major",E=w===0?[4*ye,h]:[4*ye],v=w===0?[4,h/4,ye,4]:[4*ye];if(typeof b!="object"||b===null||b.dtype!==i||b.layout!==y||!Ps(b.shape,E)||!Ps(b.packed_shape,v)||!Number.isSafeInteger(b.offset_bytes)||b.offset_bytes!==o||b.offset_bytes%256!==0||!Number.isSafeInteger(b.length_bytes)||b.length_bytes!==m[w]||b.offset_bytes+b.length_bytes>e)throw new Error(`Persistent LSTM layer ${u} tensor is invalid`);o=Yc(b.offset_bytes+b.length_bytes,256)}}}if(o!==e)throw new Error("Persistent LSTM package has trailing or missing weight bytes");return Object.assign(r,{weightPrecision:n,weightElementBytes:s})}function jc(a,e){return Yi(a,e)}function Ps(a,e){return Array.isArray(a)&&a.length===e.length&&a.every((t,r)=>Number.isSafeInteger(t)&&t===e[r])}function Yc(a,e){return Math.ceil(a/e)*e}async function ks(a,e){const t=await e(a.url);if(!t.ok)throw new Error(`Failed to load ${a.url}: HTTP ${t.status}`);const r=await t.arrayBuffer();if(a.byteLength!==void 0&&r.byteLength!==a.byteLength)throw r.byteLength<a.byteLength?Bt(a.url,r.byteLength,a.byteLength):new Error(`${a.url} has ${r.byteLength} bytes; expected ${a.byteLength}`);if(a.sha256!==void 0&&[...new Uint8Array(await crypto.subtle.digest("SHA-256",r))].map(s=>s.toString(16).padStart(2,"0")).join("")!==a.sha256.toLowerCase())throw new Error(`SHA-256 mismatch for ${a.url}`);return r}function Vc(a){return[...new Uint8Array(a)].map(e=>e.toString(16).padStart(2,"0")).join("")}function Kc(a){const e=a==="float16";return`
${e?"enable f16;":""}
struct FloatBuffer {
  values: array<f32>,
};

struct WeightBuffer {
  values: array<${e?"vec4<f16>":"vec4<f32>"}>,
};

struct Parameters {
  frames: u32,
  input_size: u32,
  matrix_forward: u32,
  bias_ih_forward: u32,
  bias_hh_forward: u32,
  matrix_reverse: u32,
  bias_ih_reverse: u32,
  bias_hh_reverse: u32,
};

@group(0) @binding(0) var<storage, read> weights: WeightBuffer;
@group(0) @binding(1) var<storage, read> sequence_input: FloatBuffer;
@group(0) @binding(2) var<storage, read_write> sequence_output: FloatBuffer;
@group(0) @binding(3) var<uniform> params: Parameters;

var<workgroup> shared_input: array<f32, 256>;
var<workgroup> hidden_state: array<f32, 128>;
var<workgroup> gate_values: array<f32, 512>;

fn scalar_weight(index: u32) -> f32 {
  return f32(weights.values[index >> 2u][index & 3u]);
}

fn weight_vector(index: u32) -> vec4<f32> {
  return vec4<f32>(weights.values[index]);
}

fn logistic(value: f32) -> f32 {
  // The trained gates stay inside +/-19. Clamping outside that range is
  // mathematically saturated and avoids Metal fast-exp producing a non-finite
  // intermediate for a transient extreme value.
  return 1.0 / (1.0 + exp(-clamp(value, -30.0, 30.0)));
}

fn stable_tanh(value: f32) -> f32 {
  // tanh is already saturated to float32 precision at this magnitude. The
  // clamp avoids Metal fast-math's non-finite path for cell states in the
  // hundreds while preserving the model's float32 result.
  return tanh(clamp(value, -15.0, 15.0));
}

@compute @workgroup_size(256, 1, 1)
fn main(
  @builtin(local_invocation_id) local_id: vec3<u32>,
  @builtin(workgroup_id) group_id: vec3<u32>,
) {
  let worker = local_id.x;
  let lane = worker & 127u;
  let gate_pair = worker >> 7u;
  let batch = group_id.x;
  let reverse = group_id.y == 1u;
  let columns = params.input_size + 128u;
  let matrix_offset = select(params.matrix_forward, params.matrix_reverse, reverse);
  let bias_ih_offset = select(params.bias_ih_forward, params.bias_ih_reverse, reverse);
  let bias_hh_offset = select(params.bias_hh_forward, params.bias_hh_reverse, reverse);
  if (worker < 128u) {
    hidden_state[lane] = 0.0;
  }
  var cell = 0.0;

  for (var step = 0u; step < params.frames; step = step + 1u) {
    let frame = select(step, params.frames - 1u - step, reverse);
    let input_base = (batch * params.frames + frame) * params.input_size;
    if (worker < params.input_size) {
      shared_input[worker] = sequence_input.values[input_base + worker];
    }
    workgroupBarrier();

    let first_gate_index = gate_pair * 2u;
    let second_gate_index = first_gate_index + 1u;
    let first_row = first_gate_index * 128u + lane;
    let second_row = second_gate_index * 128u + lane;
    var first_gate = scalar_weight(bias_ih_offset + first_row) +
      scalar_weight(bias_hh_offset + first_row);
    var second_gate = scalar_weight(bias_ih_offset + second_row) +
      scalar_weight(bias_hh_offset + second_row);

    for (var column = 0u; column < params.input_size; column = column + 4u) {
      let values = vec4<f32>(
        shared_input[column],
        shared_input[column + 1u],
        shared_input[column + 2u],
        shared_input[column + 3u],
      );
      let column_group = column >> 2u;
      let groups = columns >> 2u;
      let matrix_vec4 = matrix_offset >> 2u;
      first_gate += dot(weight_vector(matrix_vec4 + ((first_gate_index * groups + column_group) * 128u) + lane), values);
      second_gate += dot(weight_vector(matrix_vec4 + ((second_gate_index * groups + column_group) * 128u) + lane), values);
    }

    for (var column = 0u; column < 128u; column = column + 4u) {
      let values = vec4<f32>(
        hidden_state[column],
        hidden_state[column + 1u],
        hidden_state[column + 2u],
        hidden_state[column + 3u],
      );
      let recurrent_column = params.input_size + column;
      let column_group = recurrent_column >> 2u;
      let groups = columns >> 2u;
      let matrix_vec4 = matrix_offset >> 2u;
      first_gate += dot(weight_vector(matrix_vec4 + ((first_gate_index * groups + column_group) * 128u) + lane), values);
      second_gate += dot(weight_vector(matrix_vec4 + ((second_gate_index * groups + column_group) * 128u) + lane), values);
    }

    gate_values[lane * 4u + first_gate_index] = first_gate;
    gate_values[lane * 4u + second_gate_index] = second_gate;
    // Both gate workers must finish reading the previous hidden state before
    // the first worker for each hidden unit updates it.
    workgroupBarrier();
    if (worker < 128u) {
      let input_gate = gate_values[lane * 4u];
      let forget_gate = gate_values[lane * 4u + 1u];
      let cell_gate = gate_values[lane * 4u + 2u];
      let output_gate = gate_values[lane * 4u + 3u];
      cell = logistic(forget_gate) * cell + logistic(input_gate) * stable_tanh(cell_gate);
      let hidden = logistic(output_gate) * stable_tanh(cell);
      hidden_state[lane] = hidden;
      let output_index = (batch * params.frames + frame) * 256u + group_id.y * 128u + lane;
      sequence_output.values[output_index] = hidden;
    }
    // The next frame's input-load barrier makes every hidden write visible
    // before either gate worker begins the following recurrent dot product.
  }
}
`}function Xc(a,e=8){const t=a==="float16",r=e/4,n=(c,l)=>r===1?`${c}_gates`:`${c}_gates_${l}`,s=Array.from({length:r},(c,l)=>`  var ${n("first",l)} = vec4<f32>(first_bias);
  var ${n("second",l)} = vec4<f32>(second_bias);`).join(`
`),i=Array.from({length:e},(c,l)=>{const f=l===0?"":`${l*256}u + `;return`    let values_${l} = vec4<f32>(
      shared_input[${f}column],
      shared_input[${f}column + 1u],
      shared_input[${f}column + 2u],
      shared_input[${f}column + 3u],
    );`}).join(`
`),o=Array.from({length:r},(c,l)=>{const f=l*4,d=p=>Array.from({length:4},(h,g)=>`      dot(${p}, values_${f+g}),`).join(`
`);return`    ${n("first",l)} += vec4<f32>(
${d("first_weights")}
    );
    ${n("second",l)} += vec4<f32>(
${d("second_weights")}
    );`}).join(`
`),u=Array.from({length:r},(c,l)=>{const f=l*4;return`  for (var tile = 0u; tile < 4u; tile += 1u) {
    let frame = ${f===0?"first_frame + tile":`first_frame + ${f}u + tile`};
    if (frame < params.frames) {
      preactivation.values[
        preactivation_index(batch, direction, frame, first_gate_index, lane)
      ] = ${n("first",l)}[tile];
      preactivation.values[
        preactivation_index(batch, direction, frame, second_gate_index, lane)
      ] = ${n("second",l)}[tile];
    }
  }`}).join(`
`);return`
${t?"enable f16;":""}
struct FloatBuffer {
  values: array<f32>,
};

struct WeightBuffer {
  values: array<${t?"vec4<f16>":"vec4<f32>"}>,
};

struct Parameters {
  frames: u32,
  input_size: u32,
  matrix_forward: u32,
  bias_ih_forward: u32,
  bias_hh_forward: u32,
  matrix_reverse: u32,
  bias_ih_reverse: u32,
  bias_hh_reverse: u32,
};

@group(0) @binding(0) var<storage, read> weights: WeightBuffer;
@group(0) @binding(1) var<storage, read> sequence_input: FloatBuffer;
@group(0) @binding(2) var<storage, read_write> preactivation: FloatBuffer;
@group(0) @binding(3) var<uniform> params: Parameters;

var<workgroup> shared_input: array<f32, ${e*256}>;

fn scalar_weight(index: u32) -> f32 {
  return f32(weights.values[index >> 2u][index & 3u]);
}

fn weight_vector(index: u32) -> vec4<f32> {
  return vec4<f32>(weights.values[index]);
}

fn preactivation_index(
  batch: u32,
  direction: u32,
  frame: u32,
  gate: u32,
  lane: u32,
) -> u32 {
  return ((((batch * 2u + direction) * params.frames + frame) * 4u + gate) * 128u) + lane;
}

@compute @workgroup_size(256, 1, 1)
fn main(
  @builtin(local_invocation_id) local_id: vec3<u32>,
  @builtin(workgroup_id) group_id: vec3<u32>,
) {
  let worker = local_id.x;
  let lane = worker & 127u;
  let gate_pair = worker >> 7u;
  let batch = group_id.x;
  let direction = group_id.y;
  let reverse = direction == 1u;
  let first_frame = group_id.z * ${e}u;

  for (var tile = 0u; tile < ${e}u; tile += 1u) {
    let frame = first_frame + tile;
    if (worker < params.input_size) {
      let shared_index = tile * 256u + worker;
      shared_input[shared_index] = 0.0;
      if (frame < params.frames) {
        let input_base = (batch * params.frames + frame) * params.input_size;
        shared_input[shared_index] = sequence_input.values[input_base + worker];
      }
    }
  }
  workgroupBarrier();

  let columns = params.input_size + 128u;
  let groups = columns >> 2u;
  let matrix_offset = select(params.matrix_forward, params.matrix_reverse, reverse);
  let matrix_vec4 = matrix_offset >> 2u;
  let bias_ih_offset = select(params.bias_ih_forward, params.bias_ih_reverse, reverse);
  let bias_hh_offset = select(params.bias_hh_forward, params.bias_hh_reverse, reverse);
  let first_gate_index = gate_pair * 2u;
  let second_gate_index = first_gate_index + 1u;
  let first_row = first_gate_index * 128u + lane;
  let second_row = second_gate_index * 128u + lane;
  let first_bias = scalar_weight(bias_ih_offset + first_row) +
    scalar_weight(bias_hh_offset + first_row);
  let second_bias = scalar_weight(bias_ih_offset + second_row) +
    scalar_weight(bias_hh_offset + second_row);
${s}

  for (var column = 0u; column < params.input_size; column += 4u) {
${i}
    let column_group = column >> 2u;
    let first_weights = weight_vector(
      matrix_vec4 + ((first_gate_index * groups + column_group) * 128u) + lane,
    );
    let second_weights = weight_vector(
      matrix_vec4 + ((second_gate_index * groups + column_group) * 128u) + lane,
    );
${o}
  }

${u}
}
`}function Jc(a){const e=a==="float16";return`
${e?"enable f16;":""}
struct FloatBuffer {
  values: array<f32>,
};

struct WeightBuffer {
  values: array<${e?"vec4<f16>":"vec4<f32>"}>,
};

struct Parameters {
  frames: u32,
  input_size: u32,
  matrix_forward: u32,
  bias_ih_forward: u32,
  bias_hh_forward: u32,
  matrix_reverse: u32,
  bias_ih_reverse: u32,
  bias_hh_reverse: u32,
};

@group(0) @binding(0) var<storage, read> weights: WeightBuffer;
@group(0) @binding(1) var<storage, read> preactivation: FloatBuffer;
@group(0) @binding(2) var<storage, read_write> sequence_output: FloatBuffer;
@group(0) @binding(3) var<uniform> params: Parameters;

var<workgroup> hidden_state: array<f32, 128>;
var<workgroup> gate_values: array<f32, 512>;

fn weight_vector(index: u32) -> vec4<f32> {
  return vec4<f32>(weights.values[index]);
}

fn logistic(value: f32) -> f32 {
  return 1.0 / (1.0 + exp(-clamp(value, -30.0, 30.0)));
}

fn stable_tanh(value: f32) -> f32 {
  return tanh(clamp(value, -15.0, 15.0));
}

fn preactivation_index(
  batch: u32,
  direction: u32,
  frame: u32,
  gate: u32,
  lane: u32,
) -> u32 {
  return ((((batch * 2u + direction) * params.frames + frame) * 4u + gate) * 128u) + lane;
}

@compute @workgroup_size(256, 1, 1)
fn main(
  @builtin(local_invocation_id) local_id: vec3<u32>,
  @builtin(workgroup_id) group_id: vec3<u32>,
) {
  let worker = local_id.x;
  let lane = worker & 127u;
  let gate_pair = worker >> 7u;
  let batch = group_id.x;
  let direction = group_id.y;
  let reverse = direction == 1u;
  let columns = params.input_size + 128u;
  let groups = columns >> 2u;
  let matrix_offset = select(params.matrix_forward, params.matrix_reverse, reverse);
  let matrix_vec4 = matrix_offset >> 2u;
  let first_gate_index = gate_pair * 2u;
  let second_gate_index = first_gate_index + 1u;
  if (worker < 128u) {
    hidden_state[lane] = 0.0;
  }
  var cell = 0.0;
  workgroupBarrier();

  for (var step = 0u; step < params.frames; step += 1u) {
    let frame = select(step, params.frames - 1u - step, reverse);
    var first_gate = preactivation.values[
      preactivation_index(batch, direction, frame, first_gate_index, lane)
    ];
    var second_gate = preactivation.values[
      preactivation_index(batch, direction, frame, second_gate_index, lane)
    ];

    for (var column = 0u; column < 128u; column += 4u) {
      let values = vec4<f32>(
        hidden_state[column],
        hidden_state[column + 1u],
        hidden_state[column + 2u],
        hidden_state[column + 3u],
      );
      let recurrent_column = params.input_size + column;
      let column_group = recurrent_column >> 2u;
      first_gate += dot(
        weight_vector(
          matrix_vec4 + ((first_gate_index * groups + column_group) * 128u) + lane
        ),
        values,
      );
      second_gate += dot(
        weight_vector(
          matrix_vec4 + ((second_gate_index * groups + column_group) * 128u) + lane
        ),
        values,
      );
    }

    gate_values[lane * 4u + first_gate_index] = first_gate;
    gate_values[lane * 4u + second_gate_index] = second_gate;
    workgroupBarrier();
    if (worker < 128u) {
      let input_gate = gate_values[lane * 4u];
      let forget_gate = gate_values[lane * 4u + 1u];
      let cell_gate = gate_values[lane * 4u + 2u];
      let output_gate = gate_values[lane * 4u + 3u];
      cell = logistic(forget_gate) * cell + logistic(input_gate) * stable_tanh(cell_gate);
      let hidden = logistic(output_gate) * stable_tanh(cell);
      hidden_state[lane] = hidden;
      let output_index = (batch * params.frames + frame) * 256u + direction * 128u + lane;
      sequence_output.values[output_index] = hidden;
    }
    if (step + 1u < params.frames) {
      workgroupBarrier();
    }
  }
}
`}function Vi(a){const e=ve(a,"metadata");if(e.schema!=="senko.pyannote-frontend.webgpu-pack"||e.format_version!==1)throw new Error("Unsupported pyannote frontend WebGPU package");const t=ve(e.source,"metadata.source"),r=ve(e.binary,"metadata.binary"),n=ve(e.contract,"metadata.contract"),s=ve(n.input,"metadata.contract.input"),i=ve(n.output,"metadata.contract.output"),o=Bs(s.shape,[0,1,16e4],"metadata.contract.input.shape"),u=Bs(i.shape,[o[0],589,60],"metadata.contract.output.shape");if(o[0]!==1&&o[0]!==8&&o[0]!==16&&o[0]!==32)throw new Error("Unsupported pyannote frontend batch size");if(s.dtype!=="float32"||s.layout!=="BCT"||i.dtype!=="float32"||i.layout!=="BTF"||n.boundary_dtype!=="float32"||n.intermediate_dtype!=="float16"&&n.intermediate_dtype!=="float32"||n.reduction_dtype!=="float32"||n.weight_dtype!=="float16"&&n.weight_dtype!=="float32"||n.weight_dtype!==n.intermediate_dtype||n.channel_tile!==4)throw new Error("Unsupported pyannote frontend tensor contract");const c=ve(e.memory,"metadata.memory"),l=ve(c.planned_webgpu,"metadata.memory.planned_webgpu"),f=ve(l.aliased_arena,"metadata.memory.planned_webgpu.aliased_arena"),p=Ki(e.sections,"metadata.sections").map((m,_)=>Zc(m,_));if(new Set(p.map(m=>m.id)).size!==p.length)throw new Error("Duplicate pyannote frontend section id");if(p.some(m=>m.kind!=="instance_norm_affine"&&m.dtype!==n.weight_dtype))throw new Error("Pyannote frontend section precision does not match its contract");const g=J(r.section_alignment,"metadata.binary.section_alignment");if(g!==256||p.some(m=>m.byteOffset%g!==0))throw new Error("Invalid pyannote frontend section alignment");const A=J(r.byte_length,"metadata.binary.byte_length");if(p.some(m=>m.byteOffset+m.byteLength>A)||J(r.section_count,"metadata.binary.section_count")!==p.length)throw new Error("Pyannote frontend sections exceed the packed binary");return{source:{sha256:cr(t.sha256,"metadata.source.sha256")},binary:{file:_n(r.file,"metadata.binary.file"),byteLength:A,sha256:cr(r.sha256,"metadata.binary.sha256"),payloadSha256:cr(r.payload_sha256,"metadata.binary.payload_sha256"),headerBytes:J(r.header_bytes,"metadata.binary.header_bytes"),sectionAlignment:g,sectionCount:p.length},contract:{inputShape:o,outputShape:u,intermediateDtype:n.intermediate_dtype,weightDtype:n.weight_dtype},memory:{slotABytes:J(f.slot_a_bytes,"metadata.memory.planned_webgpu.aliased_arena.slot_a_bytes"),slotBBytes:J(f.slot_b_bytes,"metadata.memory.planned_webgpu.aliased_arena.slot_b_bytes"),activationArenaBytes:J(f.activation_arena_bytes,"metadata.memory.planned_webgpu.aliased_arena.activation_arena_bytes"),statisticsBytes:J(f.statistics_bytes,"metadata.memory.planned_webgpu.aliased_arena.statistics_bytes"),minimumResidentGpuBytes:J(f.minimum_resident_gpu_bytes,"metadata.memory.planned_webgpu.aliased_arena.minimum_resident_gpu_bytes")},sections:p}}function Zc(a,e){const t=`metadata.sections[${e}]`,r=ve(a,t),n=r.kind;if(n!=="conv_weight"&&n!=="conv_bias"&&n!=="instance_norm_affine")throw new Error(`${t}.kind is unsupported`);const s=r.layout;if(s!=="K_I_O4_O"&&s!=="O4"&&s!=="C4_GAMMA_BETA")throw new Error(`${t}.layout is unsupported`);if(r.dtype!=="float16"&&r.dtype!=="float32")throw new Error(`${t}.dtype must be float16/float32`);return{id:_n(r.id,`${t}.id`),kind:n,byteOffset:J(r.byte_offset,`${t}.byte_offset`),byteLength:J(r.byte_length,`${t}.byte_length`),elementCount:J(r.element_count,`${t}.element_count`),dtype:r.dtype,logicalShape:Ir(r.logical_shape,`${t}.logical_shape`),packedShape:Ir(r.packed_shape,`${t}.packed_shape`),layout:s}}function ve(a,e){if(typeof a!="object"||a===null||Array.isArray(a))throw new Error(`${e} must be an object`);return a}function Ki(a,e){if(!Array.isArray(a))throw new Error(`${e} must be an array`);return a}function _n(a,e){if(typeof a!="string"||a.length===0)throw new Error(`${e} must be a non-empty string`);return a}function J(a,e){if(typeof a!="number"||!Number.isSafeInteger(a)||a<=0)throw new Error(`${e} must be a positive integer`);return a}function Ir(a,e){const t=Ki(a,e).map((r,n)=>J(r,`${e}[${n}]`));if(t.length===0)throw new Error(`${e} must not be empty`);return t}function Bs(a,e,t){const r=Ir(a,t);if(r.length!==e.length||r.some((n,s)=>e[s]!==0&&n!==e[s]))throw new Error(`${t} does not match the static frontend contract`);return r}function cr(a,e){const t=_n(a,e);if(!/^[0-9a-f]{64}$/.test(t))throw new Error(`${e} must be SHA-256 hex`);return t}const el="SNKVADF1",Ur=256;class An{constructor(e,t){this.metadata=e,this.weightsBuffer=t,this.sections=new Map(e.sections.map(r=>[r.id,r]))}metadata;weightsBuffer;sections;destroyed=!1;static async load(e,t,r={}){const n=r.fetch??fetch,s=await n(t);if(!s.ok)throw new Error(`Pyannote frontend metadata request failed (${s.status} ${s.statusText})`);const i=Vi(await s.json());if((i.contract.intermediateDtype==="float16"||i.contract.weightDtype==="float16")&&!e.features.has("shader-f16"))throw new Error("FP16 raw pyannote frontend requires shader-f16 support");if(i.binary.byteLength>e.limits.maxStorageBufferBindingSize||i.memory.activationArenaBytes>e.limits.maxStorageBufferBindingSize||i.memory.activationArenaBytes>e.limits.maxBufferSize)throw new Error("Pyannote frontend package exceeds this WebGPU device's buffer limits");const o=new URL(t,globalThis.location?.href??"http://localhost/"),u=await n(new URL(i.binary.file,o));if(!u.ok)throw new Error(`Pyannote frontend binary request failed (${u.status} ${u.statusText})`);const c=new Uint8Array(await u.arrayBuffer());al(c,i);const l=e.createBuffer({label:"senko-pyannote-frontend-weights",size:c.byteLength,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST});return e.queue.writeBuffer(l,0,c),new An(i,l)}section(e){if(this.destroyed)throw new Error("Pyannote frontend package has been destroyed");const t=this.sections.get(e);if(t===void 0)throw new Error(`Unknown pyannote frontend section: ${e}`);return t}destroy(){this.destroyed||(this.destroyed=!0,this.weightsBuffer.destroy())}}function tl(a){if(a.byteLength<Ur)throw new Error("Truncated pyannote frontend header");if(new TextDecoder("ascii",{fatal:!0}).decode(a.subarray(0,8))!==el)throw new Error("Invalid pyannote frontend package magic");const t=new DataView(a.buffer,a.byteOffset,a.byteLength),r=t.getBigUint64(24,!0);if(r>BigInt(Number.MAX_SAFE_INTEGER))throw new Error("Pyannote frontend package length is outside JavaScript's exact range");return{formatVersion:t.getUint32(8,!0),headerBytes:t.getUint32(12,!0),sectionAlignment:t.getUint32(16,!0),sectionCount:t.getUint32(20,!0),totalBytes:Number(r),sourceSha256:Ss(a.subarray(32,64)),payloadSha256:Ss(a.subarray(64,96)),batch:t.getUint32(96,!0),samples:t.getUint32(100,!0),frames:t.getUint32(104,!0),features:t.getUint32(108,!0)}}function al(a,e){if(a.byteLength!==e.binary.byteLength)throw new Error("Pyannote frontend binary length does not match metadata");const t=tl(a.subarray(0,Ur)),r=e.contract.inputShape,n=e.contract.outputShape;if(t.formatVersion!==1||t.headerBytes!==e.binary.headerBytes||t.sectionAlignment!==e.binary.sectionAlignment||t.sectionCount!==e.binary.sectionCount||t.totalBytes!==a.byteLength||t.sourceSha256!==e.source.sha256||t.payloadSha256!==e.binary.payloadSha256||t.batch!==r[0]||t.samples!==r[2]||t.frames!==n[1]||t.features!==n[2]||ke.hex(a)!==e.binary.sha256||ke.hex(a.subarray(Ur))!==e.binary.payloadSha256)throw new Error("Pyannote frontend binary header or SHA-256 does not match metadata")}function Ss(a){let e="";for(const t of a)e+=t.toString(16).padStart(2,"0");return e}const rl=256,Xi=64,Cs=16e4,ea=80,Ji=251,nl=15975,Ca=5325,Zi=ea/4,ma=64,wn=2161,eo=Ji*4,sl=wn*4+eo*2,il={float16:sl,float32:wn*4+eo*4};class bn{constructor(e,t,r,n,s,i){this.device=e,this.gpuPackage=t,this.statsPipeline=r,this.sincPipeline=n,this.statisticsBuffer=s,this.uniformBuffer=i}device;gpuPackage;statsPipeline;sincPipeline;statisticsBuffer;uniformBuffer;destroyed=!1;static async create(e,t,r="interleaved"){const n=t.metadata.contract.intermediateDtype,s=il[n];if(e.limits.maxComputeInvocationsPerWorkgroup<rl||e.limits.maxComputeWorkgroupStorageSize<s)throw new Error("Raw pyannote Sinc stage exceeds this WebGPU device's compute limits");ul(t);const i=e.createShaderModule({label:"senko-pyannote-waveform-instance-norm",code:cl}),o=e.createShaderModule({label:`senko-pyannote-sinc-abs-pool-${r}`,code:ll(n,r)}),[u,c]=await Promise.all([i.getCompilationInfo(),o.getCompilationInfo()]),l=[...u.messages,...c.messages].filter(w=>w.type==="error");if(l.length>0)throw new Error(`Pyannote frontend WGSL failed: ${l.map(w=>w.message).join("; ")}`);const[f,d]=await Promise.all([e.createComputePipelineAsync({label:"senko-pyannote-waveform-instance-norm",layout:"auto",compute:{module:i,entryPoint:"main"}}),e.createComputePipelineAsync({label:`senko-pyannote-sinc-abs-pool-${r}`,layout:"auto",compute:{module:o,entryPoint:"main"}})]),p=e.createBuffer({label:"senko-pyannote-frontend-instance-norm-statistics",size:t.metadata.memory.statisticsBytes,usage:GPUBufferUsage.STORAGE}),h=e.createBuffer({label:"senko-pyannote-sinc-parameters",size:ma,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST}),g=new ArrayBuffer(ma),A=new DataView(g);return[t.metadata.contract.inputShape[0],Cs,ea,nl,Ca,Zi,Math.ceil(Ca/Xi),0].forEach((w,b)=>A.setUint32(b*4,w,!0)),A.setFloat32(32,1e-5,!0),e.queue.writeBuffer(h,0,g),new bn(e,t,f,d,p,h)}createDispatch(e){this.assertAlive();const t=this.gpuPackage.metadata.contract.inputShape[0]*Cs*4,r=this.gpuPackage.metadata.contract.intermediateDtype==="float16"?2:4,n=this.gpuPackage.metadata.contract.inputShape[0]*ea*Ca*r;if(e.waveform.size<t||e.pooled.size<n)throw new Error("Pyannote Sinc stage buffer is smaller than its static B8 contract");const s=this.gpuPackage.section("instance_norm:0:affine"),i=this.gpuPackage.section("conv:0:weight"),o=this.gpuPackage.section("conv:0:bias"),u=this.device.createBindGroup({label:"senko-pyannote-waveform-instance-norm-bindings",layout:this.statsPipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:e.waveform,size:t}},{binding:1,resource:{buffer:this.gpuPackage.weightsBuffer,offset:s.byteOffset,size:s.byteLength}},{binding:2,resource:{buffer:this.statisticsBuffer,size:this.gpuPackage.metadata.memory.statisticsBytes}},{binding:3,resource:{buffer:this.uniformBuffer,size:ma}}]}),c=this.device.createBindGroup({label:"senko-pyannote-sinc-abs-pool-bindings",layout:this.sincPipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:e.waveform,size:t}},{binding:1,resource:{buffer:this.statisticsBuffer,size:this.gpuPackage.metadata.memory.statisticsBytes}},{binding:2,resource:{buffer:this.gpuPackage.weightsBuffer,offset:i.byteOffset,size:i.byteLength}},{binding:3,resource:{buffer:this.gpuPackage.weightsBuffer,offset:o.byteOffset,size:o.byteLength}},{binding:4,resource:{buffer:e.pooled,size:n}},{binding:5,resource:{buffer:this.uniformBuffer,size:ma}}]});return new ol(this.gpuPackage.metadata.contract.inputShape[0],this.statsPipeline,this.sincPipeline,u,c)}destroy(){this.destroyed||(this.destroyed=!0,this.statisticsBuffer.destroy(),this.uniformBuffer.destroy())}assertAlive(){if(this.destroyed)throw new Error("Pyannote Sinc stage has been destroyed")}}class ol{constructor(e,t,r,n,s){this.batch=e,this.statsPipeline=t,this.sincPipeline=r,this.statsBindings=n,this.sincBindings=s}batch;statsPipeline;sincPipeline;statsBindings;sincBindings;encode(e,t){const r=e.beginComputePass({label:"senko-pyannote-waveform-instance-norm",...t===void 0?{}:{timestampWrites:t}});r.setPipeline(this.statsPipeline),r.setBindGroup(0,this.statsBindings),r.dispatchWorkgroups(this.batch),r.end();const n=e.beginComputePass({label:"senko-pyannote-sinc-abs-pool"});n.setPipeline(this.sincPipeline),n.setBindGroup(0,this.sincBindings),n.dispatchWorkgroups(Math.ceil(Ca/Xi),this.batch,Zi),n.end()}}function ul(a){const e=a.metadata.contract.weightDtype,t=a.section("instance_norm:0:affine"),r=a.section("conv:0:weight"),n=a.section("conv:0:bias");if(t.kind!=="instance_norm_affine"||t.layout!=="C4_GAMMA_BETA"||t.logicalShape[0]!==1||r.kind!=="conv_weight"||r.layout!=="K_I_O4_O"||r.dtype!==e||r.logicalShape[0]!==ea||r.logicalShape[1]!==1||r.logicalShape[2]!==Ji||n.kind!=="conv_bias"||n.layout!=="O4"||n.dtype!==e||n.logicalShape[0]!==ea)throw new Error("Packed pyannote Sinc sections do not match the kernel contract")}const cl=`
struct FloatBuffer { values: array<f32> };

struct Parameters {
  batch: u32,
  samples: u32,
  output_channels: u32,
  conv_frames: u32,
  pool_frames: u32,
  output_groups: u32,
  time_tiles: u32,
  reserved: u32,
  epsilon: f32,
};

@group(0) @binding(0) var<storage, read> waveform: FloatBuffer;
@group(0) @binding(1) var<storage, read> affine: FloatBuffer;
@group(0) @binding(2) var<storage, read_write> statistics: FloatBuffer;
@group(0) @binding(3) var<uniform> parameters: Parameters;

var<workgroup> partial: array<f32, 256>;

@compute @workgroup_size(256)
fn main(
  @builtin(workgroup_id) workgroup_id: vec3<u32>,
  @builtin(local_invocation_id) local_id: vec3<u32>,
) {
  let batch_index = workgroup_id.x;
  let lane = local_id.x;
  var sum = 0.0;
  var sample = lane;
  loop {
    if (sample >= parameters.samples) { break; }
    sum += waveform.values[batch_index * parameters.samples + sample];
    sample += 256u;
  }
  partial[lane] = sum;
  workgroupBarrier();
  var width = 128u;
  loop {
    if (lane < width) { partial[lane] += partial[lane + width]; }
    workgroupBarrier();
    if (width == 1u) { break; }
    width = width / 2u;
  }
  let mean = partial[0] / f32(parameters.samples);
  workgroupBarrier();

  var variance_sum = 0.0;
  sample = lane;
  loop {
    if (sample >= parameters.samples) { break; }
    let centered = waveform.values[batch_index * parameters.samples + sample] - mean;
    variance_sum += centered * centered;
    sample += 256u;
  }
  partial[lane] = variance_sum;
  workgroupBarrier();
  width = 128u;
  loop {
    if (lane < width) { partial[lane] += partial[lane + width]; }
    workgroupBarrier();
    if (width == 1u) { break; }
    width = width / 2u;
  }
  if (lane == 0u) {
    let variance = partial[0] / f32(parameters.samples);
    let scale = affine.values[0] * inverseSqrt(variance + parameters.epsilon);
    statistics.values[batch_index * 2u] = scale;
    statistics.values[batch_index * 2u + 1u] = affine.values[4] - mean * scale;
  }
}
`;function ll(a,e="interleaved"){const t=a==="float16",r=t?"f16":"f32",n=t?"HalfBuffer":"FloatBuffer",s=t?"Half4Buffer":"Float4Buffer";return`
${t?"enable f16;":""}

struct FloatBuffer { values: array<f32> };
${t?`struct HalfBuffer { values: array<f16> };
struct Half4Buffer { values: array<vec4<f16>> };`:"struct Float4Buffer { values: array<vec4<f32>> };"}

struct Parameters {
  batch: u32,
  samples: u32,
  output_channels: u32,
  conv_frames: u32,
  pool_frames: u32,
  output_groups: u32,
  time_tiles: u32,
  reserved: u32,
  epsilon: f32,
};

@group(0) @binding(0) var<storage, read> waveform: FloatBuffer;
@group(0) @binding(1) var<storage, read> statistics: FloatBuffer;
@group(0) @binding(2) var<storage, read> filters: ${s};
@group(0) @binding(3) var<storage, read> bias: ${s};
@group(0) @binding(4) var<storage, read_write> pooled: ${n};
@group(0) @binding(5) var<uniform> parameters: Parameters;

var<workgroup> signal_tile: array<f32, ${wn}>;
var<workgroup> filter_tile: array<vec4<${r}>, 251>;

@compute @workgroup_size(64)
fn main(
  @builtin(workgroup_id) workgroup_id: vec3<u32>,
  @builtin(local_invocation_id) local_id: vec3<u32>,
) {
  let lane = local_id.x;
  let pooled_start = workgroup_id.x * 64u;
  let batch_index = workgroup_id.y;
  let output_group = workgroup_id.z;
  let waveform_start = pooled_start * 3u * 10u;
  let scale = statistics.values[batch_index * 2u];
  let shift = statistics.values[batch_index * 2u + 1u];

  var tile_index = lane;
  loop {
    if (tile_index >= 2161u) { break; }
    let waveform_index = waveform_start + tile_index;
    let normalized = select(
      0.0,
      waveform.values[batch_index * parameters.samples + waveform_index] * scale + shift,
      waveform_index < parameters.samples,
    );
    signal_tile[tile_index] = normalized;
    tile_index += 64u;
  }
  var kernel_index = lane;
  loop {
    if (kernel_index >= 251u) { break; }
    filter_tile[kernel_index] =
      filters.values[kernel_index * parameters.output_groups + output_group];
    kernel_index += 64u;
  }
  workgroupBarrier();

  let pooled_frame = pooled_start + lane;
  if (pooled_frame >= parameters.pool_frames) { return; }
  ${e==="interleaved"?`var accumulated0 = vec4<f32>(bias.values[output_group]);
  var accumulated1 = accumulated0;
  var accumulated2 = accumulated0;
  let local_start = lane * 30u;
  for (var kernel = 0u; kernel < 251u; kernel += 1u) {
    let weight = vec4<f32>(filter_tile[kernel]);
    accumulated0 = fma(
      vec4<f32>(f32(signal_tile[local_start + kernel])),
      weight,
      accumulated0,
    );
    accumulated1 = fma(
      vec4<f32>(f32(signal_tile[local_start + 10u + kernel])),
      weight,
      accumulated1,
    );
    accumulated2 = fma(
      vec4<f32>(f32(signal_tile[local_start + 20u + kernel])),
      weight,
      accumulated2,
    );
  }
  let maximum = max(abs(accumulated0), max(abs(accumulated1), abs(accumulated2)));`:`var maximum = vec4<f32>(-1.0e30);
  for (var pool_lane = 0u; pool_lane < 3u; pool_lane += 1u) {
    var accumulated = vec4<f32>(bias.values[output_group]);
    let local_start = lane * 30u + pool_lane * 10u;
    for (var kernel = 0u; kernel < 251u; kernel += 1u) {
      accumulated = fma(
        vec4<f32>(f32(signal_tile[local_start + kernel])),
        vec4<f32>(filter_tile[kernel]),
        accumulated,
      );
    }
    maximum = max(maximum, abs(accumulated));
  }`}
  for (var output_lane = 0u; output_lane < 4u; output_lane += 1u) {
    let channel = output_group * 4u + output_lane;
    let output_index =
      (batch_index * parameters.output_channels + channel) * parameters.pool_frames
      + pooled_frame;
    pooled.values[output_index] = ${r}(maximum[output_lane]);
  }
}
`}const Et=64;class fl{constructor(e,t,r,n,s,i){this.pipeline=e,this.bindGroup=t,this.uniformBuffer=r,this.batch=n,this.channels=s,this.label=i}pipeline;bindGroup;uniformBuffer;batch;channels;label;encode(e){const t=e.beginComputePass({label:this.label});t.setPipeline(this.pipeline),t.setBindGroup(0,this.bindGroup),t.dispatchWorkgroups(this.channels,this.batch),t.end()}destroy(){this.uniformBuffer.destroy()}}class yn{constructor(e,t,r){this.device=e,this.gpuPackage=t,this.pipeline=r}device;gpuPackage;pipeline;static async create(e,t){const r=t.metadata.contract.intermediateDtype,n=e.createShaderModule({label:`senko-pyannote-${r}-bct-instance-norm`,code:dl(r)}),i=(await n.getCompilationInfo()).messages.filter(u=>u.type==="error");if(i.length>0)throw new Error(`Pyannote BCT InstanceNorm WGSL failed: ${i.map(u=>u.message).join("; ")}`);const o=await e.createComputePipelineAsync({label:`senko-pyannote-${r}-bct-instance-norm`,layout:"auto",compute:{module:n,entryPoint:"main"}});return new yn(e,t,o)}createDispatch(e){if(e.affine.kind!=="instance_norm_affine"||e.affine.layout!=="C4_GAMMA_BETA"||e.affine.dtype!=="float32"||e.affine.logicalShape[0]!==e.channels)throw new Error(`${e.label} affine does not match its channel count`);const t=new ArrayBuffer(Et),r=new DataView(t);r.setUint32(0,e.batch,!0),r.setUint32(4,e.channels,!0),r.setUint32(8,e.frames,!0),r.setFloat32(16,e.epsilon,!0);const n=this.device.createBuffer({label:`${e.label}-parameters`,size:Et,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});this.device.queue.writeBuffer(n,0,t);const s=this.device.createBindGroup({label:`${e.label}-bindings`,layout:this.pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:e.input,size:e.inputBytes}},{binding:1,resource:{buffer:this.gpuPackage.weightsBuffer,offset:e.affine.byteOffset,size:e.affine.byteLength}},{binding:2,resource:{buffer:e.statistics,size:e.statisticsBytes}},{binding:3,resource:{buffer:n,size:Et}}]});return new fl(this.pipeline,s,n,e.batch,e.channels,e.label)}}class hl{constructor(e,t,r,n,s,i){this.pipeline=e,this.bindGroup=t,this.uniformBuffer=r,this.batch=n,this.channels=s,this.label=i}pipeline;bindGroup;uniformBuffer;batch;channels;label;encode(e){const t=e.beginComputePass({label:this.label});t.setPipeline(this.pipeline),t.setBindGroup(0,this.bindGroup),t.dispatchWorkgroups(this.channels,this.batch),t.end()}destroy(){this.uniformBuffer.destroy()}}class vn{constructor(e,t,r){this.device=e,this.gpuPackage=t,this.pipeline=r}device;gpuPackage;pipeline;static async create(e,t){const r=e.createShaderModule({label:"senko-pyannote-f32-btf-instance-norm-leaky",code:pl}),s=(await r.getCompilationInfo()).messages.filter(o=>o.type==="error");if(s.length>0)throw new Error(`Pyannote final InstanceNorm WGSL failed: ${s.map(o=>o.message).join("; ")}`);const i=await e.createComputePipelineAsync({label:"senko-pyannote-f32-btf-instance-norm-leaky",layout:"auto",compute:{module:r,entryPoint:"main"}});return new vn(e,t,i)}createDispatch(e){if(e.affine.kind!=="instance_norm_affine"||e.affine.layout!=="C4_GAMMA_BETA"||e.affine.dtype!=="float32"||e.affine.logicalShape[0]!==e.channels)throw new Error(`${e.label} affine does not match its channel count`);const t=new ArrayBuffer(Et),r=new DataView(t);r.setUint32(0,e.batch,!0),r.setUint32(4,e.channels,!0),r.setUint32(8,e.frames,!0),r.setFloat32(16,e.epsilon,!0),r.setFloat32(20,e.leakyAlpha,!0);const n=this.device.createBuffer({label:`${e.label}-parameters`,size:Et,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});this.device.queue.writeBuffer(n,0,t);const s=this.device.createBindGroup({label:`${e.label}-bindings`,layout:this.pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:e.values,size:e.valueBytes}},{binding:1,resource:{buffer:this.gpuPackage.weightsBuffer,offset:e.affine.byteOffset,size:e.affine.byteLength}},{binding:2,resource:{buffer:n,size:Et}}]});return new hl(this.pipeline,s,n,e.batch,e.channels,e.label)}}function dl(a){const e=a==="float16";return`
${e?"enable f16;":""}
struct InputBuffer {
  values: array<${e?"f16":"f32"}>
};
struct FloatBuffer { values: array<f32> };
struct Parameters {
  batch: u32,
  channels: u32,
  frames: u32,
  reserved: u32,
  epsilon: f32,
};
@group(0) @binding(0) var<storage, read> input_values: InputBuffer;
@group(0) @binding(1) var<storage, read> affine: FloatBuffer;
@group(0) @binding(2) var<storage, read_write> statistics: FloatBuffer;
@group(0) @binding(3) var<uniform> parameters: Parameters;
var<workgroup> partial: array<f32, 128>;

@compute @workgroup_size(128)
fn main(
  @builtin(workgroup_id) group_id: vec3<u32>,
  @builtin(local_invocation_id) local_id: vec3<u32>,
) {
  let channel = group_id.x;
  let batch_index = group_id.y;
  let lane = local_id.x;
  let base = (batch_index * parameters.channels + channel) * parameters.frames;
  var sum = 0.0;
  var frame = lane;
  loop {
    if (frame >= parameters.frames) { break; }
    sum += f32(input_values.values[base + frame]);
    frame += 128u;
  }
  partial[lane] = sum;
  workgroupBarrier();
  var width = 64u;
  loop {
    if (lane < width) { partial[lane] += partial[lane + width]; }
    workgroupBarrier();
    if (width == 1u) { break; }
    width /= 2u;
  }
  let mean = partial[0] / f32(parameters.frames);
  workgroupBarrier();
  var variance_sum = 0.0;
  frame = lane;
  loop {
    if (frame >= parameters.frames) { break; }
    let centered = f32(input_values.values[base + frame]) - mean;
    variance_sum += centered * centered;
    frame += 128u;
  }
  partial[lane] = variance_sum;
  workgroupBarrier();
  width = 64u;
  loop {
    if (lane < width) { partial[lane] += partial[lane + width]; }
    workgroupBarrier();
    if (width == 1u) { break; }
    width /= 2u;
  }
  if (lane == 0u) {
    let affine_group = channel / 4u;
    let affine_lane = channel % 4u;
    let gamma = affine.values[affine_group * 8u + affine_lane];
    let beta = affine.values[affine_group * 8u + 4u + affine_lane];
    let variance = partial[0] / f32(parameters.frames);
    let scale = gamma * inverseSqrt(variance + parameters.epsilon);
    let statistics_index = (batch_index * parameters.channels + channel) * 2u;
    statistics.values[statistics_index] = scale;
    statistics.values[statistics_index + 1u] = beta - mean * scale;
  }
}
`}const pl=`
struct FloatBuffer { values: array<f32> };
struct Parameters {
  batch: u32,
  channels: u32,
  frames: u32,
  reserved: u32,
  epsilon: f32,
  leaky_alpha: f32,
};
@group(0) @binding(0) var<storage, read_write> values: FloatBuffer;
@group(0) @binding(1) var<storage, read> affine: FloatBuffer;
@group(0) @binding(2) var<uniform> parameters: Parameters;
var<workgroup> partial: array<f32, 128>;

fn offset(batch_index: u32, frame: u32, channel: u32) -> u32 {
  return (batch_index * parameters.frames + frame) * parameters.channels + channel;
}

@compute @workgroup_size(128)
fn main(
  @builtin(workgroup_id) group_id: vec3<u32>,
  @builtin(local_invocation_id) local_id: vec3<u32>,
) {
  let channel = group_id.x;
  let batch_index = group_id.y;
  let lane = local_id.x;
  var sum = 0.0;
  var frame = lane;
  loop {
    if (frame >= parameters.frames) { break; }
    sum += values.values[offset(batch_index, frame, channel)];
    frame += 128u;
  }
  partial[lane] = sum;
  workgroupBarrier();
  var width = 64u;
  loop {
    if (lane < width) { partial[lane] += partial[lane + width]; }
    workgroupBarrier();
    if (width == 1u) { break; }
    width /= 2u;
  }
  let mean = partial[0] / f32(parameters.frames);
  workgroupBarrier();
  var variance_sum = 0.0;
  frame = lane;
  loop {
    if (frame >= parameters.frames) { break; }
    let centered = values.values[offset(batch_index, frame, channel)] - mean;
    variance_sum += centered * centered;
    frame += 128u;
  }
  partial[lane] = variance_sum;
  workgroupBarrier();
  width = 64u;
  loop {
    if (lane < width) { partial[lane] += partial[lane + width]; }
    workgroupBarrier();
    if (width == 1u) { break; }
    width /= 2u;
  }
  let affine_group = channel / 4u;
  let affine_lane = channel % 4u;
  let gamma = affine.values[affine_group * 8u + affine_lane];
  let beta = affine.values[affine_group * 8u + 4u + affine_lane];
  let variance = partial[0] / f32(parameters.frames);
  let scale = gamma * inverseSqrt(variance + parameters.epsilon);
  let shift = beta - mean * scale;
  frame = lane;
  loop {
    if (frame >= parameters.frames) { break; }
    let target_index = offset(batch_index, frame, channel);
    let normalized = values.values[target_index] * scale + shift;
    values.values[target_index] = select(
      parameters.leaky_alpha * normalized,
      normalized,
      normalized >= 0.0,
    );
    frame += 128u;
  }
}
`,Te=128,Nr=16,he=5,Pt=3,Fr=Te*Pt+he-1,xs=Fr*Nr,lr=64,gl={float32:xs*4+he*Nr*8,float16:xs*2+he*Nr*8},Ms={block8:Fr*8*4+he*8*16,block16:Fr*16*4+he*16*16};class ml{constructor(e,t,r,n,s){this.pipeline=e,this.bindGroup=t,this.uniformBuffer=r,this.workgroups=n,this.label=s}pipeline;bindGroup;uniformBuffer;workgroups;label;encode(e){const t=e.beginComputePass({label:this.label});t.setPipeline(this.pipeline),t.setBindGroup(0,this.bindGroup),t.dispatchWorkgroups(...this.workgroups),t.end()}destroy(){this.uniformBuffer.destroy()}}class En{constructor(e,t,r,n,s){this.device=e,this.gpuPackage=t,this.bctPipeline=r,this.f32BtfPipeline=n,this.inputBlockChannels=s}device;gpuPackage;bctPipeline;f32BtfPipeline;inputBlockChannels;static async create(e,t,r="float16"){const n=t.metadata.contract.intermediateDtype,s=n==="float32"?"float32":r,i=n==="float32"&&e.limits.maxComputeWorkgroupStorageSize<Ms.block16?8:16,o=n==="float32"?Ms[i===16?"block16":"block8"]:gl[s];if(e.limits.maxComputeInvocationsPerWorkgroup<Te||e.limits.maxComputeWorkgroupStorageSize<o)throw new Error(`Raw pyannote Conv5 needs ${o} workgroup bytes and ${Te} lanes`);const u=n==="float16"?"f16-bct":"f32-bct",c=e.createShaderModule({label:`senko-pyannote-conv5-pool-${u}-${s}`,code:$s(u,n,s,i)}),l=e.createShaderModule({label:`senko-pyannote-conv5-pool-f32-btf-${s}`,code:$s("f32-btf",n,s,i)}),[f,d]=await Promise.all([c.getCompilationInfo(),l.getCompilationInfo()]),p=[...f.messages,...d.messages].filter(A=>A.type==="error");if(p.length>0)throw new Error(`Pyannote Conv5/Pool WGSL failed: ${p.map(A=>A.message).join("; ")}`);const[h,g]=await Promise.all([e.createComputePipelineAsync({label:`senko-pyannote-conv5-pool-${u}-${s}`,layout:"auto",compute:{module:c,entryPoint:"main"}}),e.createComputePipelineAsync({label:`senko-pyannote-conv5-pool-f32-btf-${s}`,layout:"auto",compute:{module:l,entryPoint:"main"}})]);return new En(e,t,h,g,i)}createDispatch(e){_l(e);const t=this.gpuPackage.metadata.contract.intermediateDtype;if(e.weight.dtype!==t||e.outputLayout!=="f32-btf"&&e.outputLayout!==(t==="float16"?"f16-bct":"f32-bct"))throw new Error(`${e.label} precision does not match its frontend package`);const r=e.outputLayout!=="f32-btf"?this.bctPipeline:this.f32BtfPipeline,n=new ArrayBuffer(lr),s=new DataView(n);[e.batch,e.inputChannels,e.outputChannels,e.inputFrames,e.outputFrames,e.outputChannels/4,Math.ceil(e.inputChannels/this.inputBlockChannels),0].forEach((c,l)=>s.setUint32(l*4,c,!0)),s.setFloat32(32,e.leakyAlpha,!0);const o=this.device.createBuffer({label:`${e.label}-parameters`,size:lr,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});this.device.queue.writeBuffer(o,0,n);const u=this.device.createBindGroup({label:`${e.label}-bindings`,layout:r.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:e.input,size:e.inputBytes}},{binding:1,resource:{buffer:e.statistics,size:e.statisticsBytes}},{binding:2,resource:{buffer:this.gpuPackage.weightsBuffer,offset:e.weight.byteOffset,size:e.weight.byteLength}},{binding:3,resource:{buffer:this.gpuPackage.weightsBuffer,offset:e.bias.byteOffset,size:e.bias.byteLength}},{binding:4,resource:{buffer:e.output,size:e.outputBytes}},{binding:5,resource:{buffer:o,size:lr}}]});return new ml(r,u,o,[Math.ceil(e.outputFrames/Te),e.batch,e.outputChannels/4],e.label)}}function _l(a){const e=a.weight.dtype;if(a.inputChannels<=0||a.outputChannels<=0||a.outputChannels%4!==0||a.weight.kind!=="conv_weight"||a.weight.layout!=="K_I_O4_O"||e!=="float16"&&e!=="float32"||a.weight.logicalShape[0]!==a.outputChannels||a.weight.logicalShape[1]!==a.inputChannels||a.weight.logicalShape[2]!==he||a.bias.kind!=="conv_bias"||a.bias.layout!=="O4"||a.bias.dtype!==e||a.bias.logicalShape[0]!==a.outputChannels)throw new Error(`${a.label} packed convolution sections are invalid`);const t=Math.floor((a.inputFrames-he-(Pt-1))/Pt)+1;if(a.outputFrames!==t)throw new Error(`${a.label} frame geometry is invalid`)}function $s(a,e="float16",t="float16",r=16){if(e==="float32"&&t!=="float32")throw new Error("FP32 Conv5 storage requires FP32 activation scratch");if(a==="f16-bct"!=(e==="float16")&&a!=="f32-btf")throw new Error("Conv5 BCT output layout must match storage precision");const n=e==="float16",s=n?"f16":"f32",i=n?"HalfBuffer":"FloatBuffer",o=n?"Half4Buffer":"Float4Buffer",u=n?`struct HalfBuffer { values: array<f16> };
struct Half4Buffer { values: array<vec4<f16>> };`:"struct Float4Buffer { values: array<vec4<f32>> };",c=a==="f16-bct"?"@group(0) @binding(4) var<storage, read_write> output_values: HalfBuffer;":"@group(0) @binding(4) var<storage, read_write> output_values: FloatBuffer;",l=a!=="f32-btf"?`let output_index =
      (batch_index * parameters.output_channels + output_channel) * parameters.output_frames
      + output_frame;
    output_values.values[output_index] = ${s}(maximum[output_lane]);`:`let output_index =
      (batch_index * parameters.output_frames + output_frame) * parameters.output_channels
      + output_channel;
    output_values.values[output_index] = maximum[output_lane];`,f=t==="float16"?"f16":"f32",d=t==="float16"?"f16(activated)":"activated",p=Te*Pt+he-1,h=p*r;return`
${n?"enable f16;":""}
struct FloatBuffer { values: array<f32> };
${u}
struct Parameters {
  batch: u32,
  input_channels: u32,
  output_channels: u32,
  input_frames: u32,
  output_frames: u32,
  output_groups: u32,
  input_blocks: u32,
  reserved: u32,
  leaky_alpha: f32,
};
@group(0) @binding(0) var<storage, read> input_values: ${i};
@group(0) @binding(1) var<storage, read> statistics: FloatBuffer;
@group(0) @binding(2) var<storage, read> filters: ${o};
@group(0) @binding(3) var<storage, read> bias: ${o};
${c}
@group(0) @binding(5) var<uniform> parameters: Parameters;

var<workgroup> input_tile: array<${f}, ${h}>;
var<workgroup> filter_tile: array<vec4<${s}>, ${he*r}>;

@compute @workgroup_size(${Te})
fn main(
  @builtin(workgroup_id) group_id: vec3<u32>,
  @builtin(local_invocation_id) local_id: vec3<u32>,
) {
  let lane = local_id.x;
  let output_start = group_id.x * ${Te}u;
  let output_frame = output_start + lane;
  let batch_index = group_id.y;
  let output_group = group_id.z;
  var accumulated0 = vec4<f32>(bias.values[output_group]);
  var accumulated1 = accumulated0;
  var accumulated2 = accumulated0;

  for (var input_block = 0u; input_block < parameters.input_blocks; input_block += 1u) {
    var tile_index = lane;
    loop {
      if (tile_index >= ${h}u) { break; }
      let block_channel = tile_index / ${p}u;
      let tile_frame = tile_index % ${p}u;
      let input_channel = input_block * ${r}u + block_channel;
      let input_frame = output_start * ${Pt}u + tile_frame;
      var activated = 0.0;
      if (input_channel < parameters.input_channels && input_frame < parameters.input_frames) {
        let input_index =
          (batch_index * parameters.input_channels + input_channel) * parameters.input_frames
          + input_frame;
        let statistics_index =
          (batch_index * parameters.input_channels + input_channel) * 2u;
        let normalized =
          f32(input_values.values[input_index]) * statistics.values[statistics_index]
          + statistics.values[statistics_index + 1u];
        activated = select(
          parameters.leaky_alpha * normalized,
          normalized,
          normalized >= 0.0,
        );
      }
      input_tile[tile_index] = ${d};
      tile_index += ${Te}u;
    }
    var weight_index = lane;
    loop {
      if (weight_index >= ${he*r}u) { break; }
      let kernel = weight_index / ${r}u;
      let block_channel = weight_index % ${r}u;
      let input_channel = input_block * ${r}u + block_channel;
      filter_tile[weight_index] = vec4<${s}>(0.0);
      if (input_channel < parameters.input_channels) {
        let source =
          (kernel * parameters.input_channels + input_channel) * parameters.output_groups
          + output_group;
        filter_tile[weight_index] = filters.values[source];
      }
      weight_index += ${Te}u;
    }
    workgroupBarrier();

    if (output_frame < parameters.output_frames) {
      for (var block_channel = 0u; block_channel < ${r}u; block_channel += 1u) {
        for (var kernel = 0u; kernel < ${he}u; kernel += 1u) {
          let weight = vec4<f32>(
            filter_tile[kernel * ${r}u + block_channel]
          );
          let tile_base = block_channel * ${p}u + lane * ${Pt}u + kernel;
          accumulated0 = fma(vec4<f32>(f32(input_tile[tile_base])), weight, accumulated0);
          accumulated1 = fma(vec4<f32>(f32(input_tile[tile_base + 1u])), weight, accumulated1);
          accumulated2 = fma(vec4<f32>(f32(input_tile[tile_base + 2u])), weight, accumulated2);
        }
      }
    }
    workgroupBarrier();
  }

  if (output_frame >= parameters.output_frames) { return; }
  let maximum = max(accumulated0, max(accumulated1, accumulated2));
  for (var output_lane = 0u; output_lane < 4u; output_lane += 1u) {
    let output_channel = output_group * 4u + output_lane;
    ${l}
  }
}
`}const Ls={convActivationTilePrecision:"float16",sincAccumulationSchedule:"interleaved"};class Pn{constructor(e,t,r,n,s,i,o,u,c,l){this.device=e,this.gpuPackage=t,this.sincKernel=r,this.norm0Dispatch=n,this.conv1Dispatch=s,this.norm1Dispatch=i,this.conv2Dispatch=o,this.finalNormDispatch=u,this.waveformBuffer=c,this.pooledSincBuffer=l,this.frontendOutputBuffer=l,this.sincDispatch=r.createDispatch({waveform:c,pooled:l});const f=t.metadata,d=f.memory.activationArenaBytes-f.memory.statisticsBytes;this.gpuBytes={weights:f.binary.byteLength,activationSlots:d,statistics:f.memory.statisticsBytes,uniforms:384,total:f.binary.byteLength+d+f.memory.statisticsBytes+384}}device;gpuPackage;sincKernel;norm0Dispatch;conv1Dispatch;norm1Dispatch;conv2Dispatch;finalNormDispatch;waveformBuffer;pooledSincBuffer;frontendOutputBuffer;sincDispatch;gpuBytes;destroyed=!1;static async create(e,t,r={}){const n=await An.load(e,t,r);let s,i,o,u,c,l,f,d;try{s=e.createBuffer({label:"senko-pyannote-frontend-slot-b-waveform-pool1",size:n.metadata.memory.slotBBytes,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST}),i=e.createBuffer({label:"senko-pyannote-frontend-slot-a-pool0-features",size:n.metadata.memory.slotABytes,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC});const p=r.convActivationTilePrecision??Ls.convActivationTilePrecision,h=r.sincAccumulationSchedule??Ls.sincAccumulationSchedule,g=n.metadata.contract.intermediateDtype,A=g==="float16"?2:4,m=g==="float16"?"f16-bct":"f32-bct";o=await bn.create(e,n,h);const[_,w,b]=await Promise.all([yn.create(e,n),En.create(e,n,p),vn.create(e,n)]),y=n.metadata.contract.inputShape[0],E=o.statisticsBuffer,v=n.metadata.memory.statisticsBytes;return u=_.createDispatch({label:"senko-pyannote-pool0-instance-norm",input:i,inputBytes:y*80*5325*A,statistics:E,statisticsBytes:v,affine:n.section("instance_norm:1:affine"),batch:y,channels:80,frames:5325,epsilon:1e-5}),c=w.createDispatch({label:"senko-pyannote-conv1-pool",input:i,inputBytes:y*80*5325*A,output:s,outputBytes:y*60*1773*A,statistics:E,statisticsBytes:v,weight:n.section("conv:1:weight"),bias:n.section("conv:1:bias"),batch:y,inputChannels:80,outputChannels:60,inputFrames:5325,outputFrames:1773,outputLayout:m,leakyAlpha:.01}),l=_.createDispatch({label:"senko-pyannote-pool1-instance-norm",input:s,inputBytes:y*60*1773*A,statistics:E,statisticsBytes:v,affine:n.section("instance_norm:2:affine"),batch:y,channels:60,frames:1773,epsilon:1e-5}),f=w.createDispatch({label:"senko-pyannote-conv2-pool",input:s,inputBytes:y*60*1773*A,output:i,outputBytes:y*60*589*4,statistics:E,statisticsBytes:v,weight:n.section("conv:2:weight"),bias:n.section("conv:2:bias"),batch:y,inputChannels:60,outputChannels:60,inputFrames:1773,outputFrames:589,outputLayout:"f32-btf",leakyAlpha:.01}),d=b.createDispatch({label:"senko-pyannote-final-instance-norm-leaky",values:i,valueBytes:y*589*60*4,affine:n.section("instance_norm:3:affine"),batch:y,channels:60,frames:589,epsilon:1e-5,leakyAlpha:.01}),new Pn(e,n,o,u,c,l,f,d,s,i)}catch(p){throw u?.destroy(),c?.destroy(),l?.destroy(),f?.destroy(),d?.destroy(),o?.destroy(),s?.destroy(),i?.destroy(),n.destroy(),p}}uploadWaveform(e){if(this.assertAlive(),e.byteLength!==this.waveformBuffer.size)throw new Error("Waveform does not match the static raw pyannote frontend batch");const t=e.buffer instanceof ArrayBuffer?new Float32Array(e.buffer,e.byteOffset,e.length):new Float32Array(e);this.device.queue.writeBuffer(this.waveformBuffer,0,t)}encodeSincStage(e){this.assertAlive(),this.sincDispatch.encode(e)}encodeConv1Stage(e){this.assertAlive(),this.norm0Dispatch.encode(e),this.conv1Dispatch.encode(e)}encodeConv2AndFinalStage(e){this.assertAlive(),this.norm1Dispatch.encode(e),this.conv2Dispatch.encode(e),this.finalNormDispatch.encode(e)}encode(e,t){this.assertAlive(),this.sincDispatch.encode(e,t),this.norm0Dispatch.encode(e),this.conv1Dispatch.encode(e),this.norm1Dispatch.encode(e),this.conv2Dispatch.encode(e),this.finalNormDispatch.encode(e)}destroy(){this.destroyed||(this.destroyed=!0,this.norm0Dispatch.destroy(),this.conv1Dispatch.destroy(),this.norm1Dispatch.destroy(),this.conv2Dispatch.destroy(),this.finalNormDispatch.destroy(),this.sincKernel.destroy(),this.waveformBuffer.destroy(),this.pooledSincBuffer.destroy(),this.gpuPackage.destroy())}assertAlive(){if(this.destroyed)throw new Error("Raw pyannote frontend has been destroyed")}}function to(a){const e=_t(a,"metadata");if(e.schema!=="senko.pyannote-tail.webgpu-pack"||e.format_version!==1)throw new Error("Unsupported raw pyannote tail package");const t=_t(e.source,"metadata.source"),r=_t(e.binary,"metadata.binary"),n=_t(e.contract,"metadata.contract"),s=zr(n.input_shape,"metadata.contract.input_shape"),i=zr(n.output_shape,"metadata.contract.output_shape");if(s.length!==3||i.length!==3||s[0]!==i[0]||s[1]!==589||s[2]!==256||i[1]!==589||i[2]!==7||n.boundary_dtype!=="float32"||n.weight_dtype!=="float16"&&n.weight_dtype!=="float32"||n.accumulator_dtype!=="float32")throw new Error("Unsupported raw pyannote tail tensor contract");const o=ao(e.sections,"metadata.sections").map((f,d)=>Al(f,d)),u=new Map(o.map(f=>[f.id,f]));if(u.size!==6||u.size!==o.length)throw new Error("Raw pyannote tail requires six unique sections");if(o.some(f=>f.dtype!==n.weight_dtype))throw new Error("Raw pyannote tail section precision does not match its contract");const c=$e(r.byte_length,"metadata.binary.byte_length");if(r.header_bytes!==256||r.section_alignment!==256||r.section_count!==o.length||o.some(f=>f.byteOffset%256!==0||f.byteOffset+f.byteLength>c))throw new Error("Raw pyannote tail binary layout is invalid");const l=_t(e.memory,"metadata.memory");return{sourceSha256:fr(t.sha256,"metadata.source.sha256"),binary:{file:kn(r.file,"metadata.binary.file"),byteLength:c,sha256:fr(r.sha256,"metadata.binary.sha256"),payloadSha256:fr(r.payload_sha256,"metadata.binary.payload_sha256"),sectionCount:o.length},batch:s[0],weightPrecision:n.weight_dtype,weightBytes:$e(l.weight_buffer_bytes,"metadata.memory.weight_buffer_bytes"),outputBytes:$e(l.output_buffer_bytes,"metadata.memory.output_buffer_bytes"),readbackBytes:$e(l.readback_buffer_bytes,"metadata.memory.readback_buffer_bytes"),uniformBytes:$e(l.uniform_bytes,"metadata.memory.uniform_bytes"),explicitGpuBytes:$e(l.explicit_gpu_bytes,"metadata.memory.explicit_gpu_bytes"),sections:u}}function Al(a,e){const t=`metadata.sections[${e}]`,r=_t(a,t);if(r.kind!=="matrix"&&r.kind!=="bias"||r.layout!=="I_O4_O"&&r.layout!=="O4"||r.dtype!=="float16"&&r.dtype!=="float32")throw new Error(`${t} has an unsupported storage contract`);return{id:kn(r.id,`${t}.id`),kind:r.kind,byteOffset:$e(r.byte_offset,`${t}.byte_offset`),byteLength:$e(r.byte_length,`${t}.byte_length`),logicalShape:zr(r.logical_shape,`${t}.logical_shape`),layout:r.layout,dtype:r.dtype}}function _t(a,e){if(typeof a!="object"||a===null||Array.isArray(a))throw new Error(`${e} must be an object`);return a}function ao(a,e){if(!Array.isArray(a))throw new Error(`${e} must be an array`);return a}function zr(a,e){return ao(a,e).map((t,r)=>$e(t,`${e}[${r}]`))}function $e(a,e){if(typeof a!="number"||!Number.isSafeInteger(a)||a<=0)throw new Error(`${e} must be a positive integer`);return a}function kn(a,e){if(typeof a!="string"||a.length===0)throw new Error(`${e} must be a non-empty string`);return a}function fr(a,e){const t=kn(a,e);if(!/^[0-9a-f]{64}$/.test(t))throw new Error(`${e} must be SHA-256 hex`);return t}const wl="SNKVADT1",hr=256,Ts=64;class Bn{constructor(e,t,r,n,s,i,o){this.metadata=e,this.weightsBuffer=t,this.uniformBuffer=r,this.pipeline=n,this.bindGroup=s,this.outputBuffer=i,this.readbackBuffer=o,this.gpuBytes={weights:t.size,output:i.size,readback:o.size,uniform:r.size,total:t.size+i.size+o.size+r.size}}metadata;weightsBuffer;uniformBuffer;pipeline;bindGroup;outputBuffer;readbackBuffer;gpuBytes;destroyed=!1;static async create(e,t,r,n=fetch){const s=await n(r);if(!s.ok)throw new Error(`Raw tail metadata HTTP ${s.status}`);const i=to(await s.json());if(i.weightPrecision==="float16"&&!e.features.has("shader-f16"))throw new Error("FP16 raw pyannote tail requires shader-f16 support");const o=new URL(i.binary.file,new URL(r,globalThis.location?.href??"http://localhost/")),u=await n(o);if(!u.ok)throw new Error(`Raw tail binary HTTP ${u.status}`);const c=new Uint8Array(await u.arrayBuffer());bl(c,i);const l=e.createShaderModule({label:`senko-pyannote-raw-tail-${i.weightPrecision}`,code:yl(i.weightPrecision)}),d=(await l.getCompilationInfo()).messages.filter(v=>v.type==="error");if(d.length>0)throw new Error(`Pyannote tail WGSL failed: ${d.map(v=>v.message).join("; ")}`);const p=await e.createComputePipelineAsync({label:"senko-pyannote-raw-tail",layout:"auto",compute:{module:l,entryPoint:"main"}}),h=e.createBuffer({label:"senko-pyannote-tail-weights",size:c.byteLength,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST}),g=e.createBuffer({label:"senko-pyannote-tail-output",size:i.outputBytes,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC}),A=e.createBuffer({label:"senko-pyannote-tail-readback",size:i.readbackBytes,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ}),m=e.createBuffer({label:"senko-pyannote-tail-parameters",size:Ts,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});e.queue.writeBuffer(h,0,c);const _=new ArrayBuffer(Ts),w=new DataView(_),b=i.weightPrecision==="float16"?8:16,y=[dt(i,"linear:0:weight").byteOffset/b,dt(i,"linear:0:bias").byteOffset/b,dt(i,"linear:1:weight").byteOffset/b,dt(i,"linear:1:bias").byteOffset/b,dt(i,"linear:2:weight").byteOffset/b,dt(i,"linear:2:bias").byteOffset/b];[i.batch,589,256,128,7,...y].forEach((v,P)=>w.setUint32(P*4,v,!0)),w.setFloat32(44,.01,!0),e.queue.writeBuffer(m,0,_);const E=e.createBindGroup({label:"senko-pyannote-raw-tail-bindings",layout:p.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:t,size:i.batch*589*256*4}},{binding:1,resource:{buffer:h,size:h.size}},{binding:2,resource:{buffer:g,size:g.size}},{binding:3,resource:{buffer:m,size:m.size}}]});return new Bn(i,h,m,p,E,g,A)}encode(e,t=!1,r){this.assertAlive();const n=e.beginComputePass({label:"senko-pyannote-raw-tail",...r===void 0?{}:{timestampWrites:r}});n.setPipeline(this.pipeline),n.setBindGroup(0,this.bindGroup),n.dispatchWorkgroups(589,this.metadata.batch),n.end(),t&&e.copyBufferToBuffer(this.outputBuffer,0,this.readbackBuffer,0,this.metadata.outputBytes)}async readback(){this.assertAlive(),await this.readbackBuffer.mapAsync(GPUMapMode.READ);try{return new Float32Array(this.readbackBuffer.getMappedRange()).slice()}finally{this.readbackBuffer.unmap()}}destroy(){this.destroyed||(this.destroyed=!0,this.weightsBuffer.destroy(),this.uniformBuffer.destroy(),this.outputBuffer.destroy(),this.readbackBuffer.destroy())}assertAlive(){if(this.destroyed)throw new Error("Raw pyannote tail has been destroyed")}}function dt(a,e){const t=a.sections.get(e);if(t===void 0)throw new Error(`Missing raw tail section ${e}`);return t}function bl(a,e){if(a.byteLength!==e.binary.byteLength||a.byteLength<hr)throw new Error("Raw pyannote tail binary length mismatch");const t=new TextDecoder("ascii",{fatal:!0}).decode(a.subarray(0,8)),r=new DataView(a.buffer,a.byteOffset,a.byteLength);if(t!==wl||r.getUint32(8,!0)!==1||r.getUint32(12,!0)!==hr||r.getUint32(20,!0)!==e.binary.sectionCount||Number(r.getBigUint64(24,!0))!==a.byteLength||Ds(a.subarray(32,64))!==e.sourceSha256||Ds(a.subarray(64,96))!==e.binary.payloadSha256||r.getUint32(96,!0)!==e.batch||r.getUint32(100,!0)!==589||r.getUint32(104,!0)!==256||r.getUint32(108,!0)!==7||ke.hex(a)!==e.binary.sha256||ke.hex(a.subarray(hr))!==e.binary.payloadSha256)throw new Error("Raw pyannote tail header/SHA mismatch")}function Ds(a){let e="";for(const t of a)e+=t.toString(16).padStart(2,"0");return e}function yl(a){const e=a==="float16";return`
${e?"enable f16;":""}
struct FloatBuffer { values: array<f32> };
struct WeightBuffer {
  values: array<${e?"vec4<f16>":"vec4<f32>"}>
};
struct Parameters {
  batch: u32,
  frames: u32,
  input_features: u32,
  hidden: u32,
  classes: u32,
  weight0: u32,
  bias0: u32,
  weight1: u32,
  bias1: u32,
  weight2: u32,
  bias2: u32,
  leaky_alpha: f32,
};
@group(0) @binding(0) var<storage, read> recurrent: FloatBuffer;
@group(0) @binding(1) var<storage, read> packed: WeightBuffer;
@group(0) @binding(2) var<storage, read_write> logits: FloatBuffer;
@group(0) @binding(3) var<uniform> parameters: Parameters;
var<workgroup> input_cache: array<f32, 256>;
var<workgroup> hidden0: array<f32, 128>;
var<workgroup> hidden1: array<f32, 128>;

fn packed_value(offset: u32, input_index: u32, output_index: u32, groups: u32) -> f32 {
  return f32(packed.values[offset + input_index * groups + output_index / 4u][output_index % 4u]);
}

fn activate(value: f32) -> f32 {
  return select(parameters.leaky_alpha * value, value, value >= 0.0);
}

@compute @workgroup_size(128)
fn main(
  @builtin(workgroup_id) group_id: vec3<u32>,
  @builtin(local_invocation_id) local_id: vec3<u32>,
) {
  let frame = group_id.x;
  let batch_index = group_id.y;
  let lane = local_id.x;
  let input_base = (batch_index * parameters.frames + frame) * parameters.input_features;
  input_cache[lane] = recurrent.values[input_base + lane];
  input_cache[lane + 128u] = recurrent.values[input_base + lane + 128u];
  workgroupBarrier();

  var accumulated = f32(packed.values[parameters.bias0 + lane / 4u][lane % 4u]);
  for (var input_index = 0u; input_index < 256u; input_index += 1u) {
    accumulated = fma(
      input_cache[input_index],
      packed_value(parameters.weight0, input_index, lane, 32u),
      accumulated,
    );
  }
  hidden0[lane] = activate(accumulated);
  workgroupBarrier();

  accumulated = f32(packed.values[parameters.bias1 + lane / 4u][lane % 4u]);
  for (var input_index = 0u; input_index < 128u; input_index += 1u) {
    accumulated = fma(
      hidden0[input_index],
      packed_value(parameters.weight1, input_index, lane, 32u),
      accumulated,
    );
  }
  hidden1[lane] = activate(accumulated);
  workgroupBarrier();

  if (lane < parameters.classes) {
    accumulated = f32(packed.values[parameters.bias2 + lane / 4u][lane % 4u]);
    for (var input_index = 0u; input_index < 128u; input_index += 1u) {
      accumulated = fma(
        hidden1[input_index],
        packed_value(parameters.weight2, input_index, lane, 2u),
        accumulated,
      );
    }
    logits.values[(batch_index * parameters.frames + frame) * parameters.classes + lane] = accumulated;
  }
}
`}const je=16e3,ee=16e4,de=589,Ee=7,vl=.016875,ro=.25,no=.1;function so(a){if(!Number.isSafeInteger(a)||a<0)throw new RangeError(`Invalid sample count: ${a}`);const e=[];for(let t=0;t<a;t+=ee){const r=Math.min(ee,a-t);e.push({sampleOffset:t,sampleCount:r,timeOffset:t/je})}return e}function El(a,e,t={}){const r=e.length*de*Ee;if(a.length<r)throw new RangeError(`VAD output has ${a.length} values; expected at least ${r}`);const n=t.frameStepSeconds??vl,s=[];for(let i=0;i<e.length;i+=1){const o=e[i];let u=!1,c=0;for(let l=0;l<de;l+=1){const f=(i*de+l)*Ee;let d=0,p=a[f];for(let A=1;A<Ee;A+=1){const m=a[f+A];m>p&&(p=m,d=A)}const h=d!==0,g=o.timeOffset+l*n;h&&!u?(u=!0,c=g):!h&&u&&(s.push({start:c,end:g}),u=!1)}u&&s.push({start:c,end:o.timeOffset+de*n})}return Pl(s,t)}function Pl(a,e={}){if(a.length===0)return[];const t=e.mergeGapSeconds??no,r=e.minSpeechSeconds??ro,n=[...a].sort((o,u)=>o.start-u.start),s=[];let i={...n[0]};for(let o=1;o<n.length;o+=1){const u=n[o];u.start-i.end<=t?i.end=Math.max(i.end,u.end):(s.push(i),i={...u})}return s.push(i),s.map(o=>({start:Math.max(0,o.start),end:o.end})).filter(o=>o.end-o.start>=r)}async function*kl(a,e){if(e.chunkSamples!==ee)throw new Error(`Unsupported VAD chunk size: ${e.chunkSamples}`);if(e.outputFrames!==de||e.outputClasses!==Ee)throw new Error(`Unsupported VAD output shape: ${e.outputFrames}x${e.outputClasses}`);const t=e.batchSize*ee,r=new Float32Array(t);let n=0,s=0;for(;;){r.fill(0);const i=await a.readSamplesInto(n,r,0,t);if(i===0)return;const o=n+i,u=i<t||await a.clipEnd(o+1)===o,c=[];for(let p=n;p<o;p+=ee)c.push({sampleOffset:p,sampleCount:Math.min(ee,o-p),timeOffset:p/je});const l=await e.run(r,c.length),f=c.length*de*Ee,d=c.at(-1);if(s+=c.length,yield{rawSegments:El(l.subarray(0,f),c,{minSpeechSeconds:0,mergeGapSeconds:0}),nextUnprocessedChunkTime:(d.sampleOffset+ee)/je,completedChunks:s,totalChunks:u?s:a.knownSampleCount===void 0?void 0:so(a.knownSampleCount).length,final:u},u)return;n=o}}class Sn{constructor(e,t,r,n,s){this.batchSize=e,this.device=t,this.frontend=r,this.lstm=n,this.tail=s,this.gpuBufferBytes={frontend:r.gpuBytes,lstm:n.bufferBytes,tail:s.gpuBytes,totalOwned:r.gpuBytes.total+n.bufferBytes.total+s.gpuBytes.total}}batchSize;device;frontend;lstm;tail;chunkSamples=ee;outputFrames=de;outputClasses=Ee;gpuBufferBytes;running=!1;released=!1;static async create(e,t,r,n,s=fetch){let i,o,u;try{n?.("Loading direct WebGPU frontend"),i=await Pn.create(e,r.frontendMetadata.url,{fetch:Rs(r.frontendMetadata,s)});const c=i.gpuPackage.metadata.contract.inputShape[0];if(c!==t.batchSize)throw new Error(`Direct WebGPU frontend is B${c}; selected B${t.batchSize}`);if(o=await mn.create(e,t.batchSize,i.frontendOutputBuffer,t.weights,t.metadata,n,s),n?.("Loading direct WebGPU tail"),u=await Bn.create(e,o.outputBuffer,r.tailMetadata.url,Rs(r.tailMetadata,s)),u.metadata.batch!==t.batchSize)throw new Error(`Direct WebGPU tail is B${u.metadata.batch}; selected B${t.batchSize}`);const l=i.gpuPackage.metadata.contract;if(l.intermediateDtype!==t.precision||l.weightDtype!==t.precision||o.weightPrecision!==t.precision||u.metadata.weightPrecision!==t.precision)throw new Error(`Direct WebGPU VAD package precision does not match selected ${t.precision}`);const f=new Sn(t.batchSize,e,i,o,u);if(f.gpuBufferBytes.totalOwned!==t.directWebGpu.explicitGpuBytes)throw new Error(`Direct WebGPU VAD owns ${f.gpuBufferBytes.totalOwned} GPU bytes; manifest declares ${t.directWebGpu.explicitGpuBytes}`);return n?.("Direct WebGPU pyannote ready"),f}catch(c){throw u?.destroy(),o?.release(),i?.destroy(),c}}async run(e){if(this.released)throw new Error("VAD backend has been released");if(this.running)throw new Error("Concurrent VAD runs are not supported");const t=this.batchSize*this.chunkSamples;if(e.length!==t)throw new RangeError(`VAD input has ${e.length} values; expected ${t}`);this.running=!0;try{this.frontend.uploadWaveform(e);const r=this.device.createCommandEncoder({label:"senko-pyannote-direct-webgpu"});this.frontend.encode(r),this.lstm.encode(r),this.tail.encode(r,!0),this.device.queue.submit([r.finish()]);const n=await this.tail.readback(),s=this.batchSize*this.outputFrames*this.outputClasses;if(n.length!==s)throw new Error(`Direct WebGPU VAD output has ${n.length} values; expected ${s}`);return n}finally{this.running=!1}}async release(){if(!this.released){if(this.running)throw new Error("Cannot release VAD while inference is running");this.released=!0,await this.device.queue.onSubmittedWorkDone(),this.tail.destroy(),this.lstm.release(),this.frontend.destroy()}}}function Rs(a,e){const t=new URL(a.url,globalThis.location?.href??"http://localhost/").href;return async(r,n)=>{const s=await e(r,n),i=new URL(r instanceof Request?r.url:r.toString(),globalThis.location?.href??"http://localhost/").href;if(!s.ok||i!==t)return s;const o=await s.arrayBuffer();if(o.byteLength!==a.byteLength)throw o.byteLength<a.byteLength?Bt(a.url,o.byteLength,a.byteLength):new Error(`Direct WebGPU metadata has ${o.byteLength} bytes; expected ${a.byteLength}`);const u=Bl(await crypto.subtle.digest("SHA-256",o));if(u!==a.sha256.toLowerCase())throw new Error(`Direct WebGPU metadata SHA-256 mismatch: ${u}`);return new Response(o,{status:s.status,statusText:s.statusText,headers:s.headers})}}function Bl(a){let e="";for(const t of new Uint8Array(a))e+=t.toString(16).padStart(2,"0");return e}const aa={vadSourceSha256:"da85c29829d4002daedd676e012936488234d9255e65e86dfab9bec6b1729298",embeddingSourceSha256:"92f29b94e6948786a26778c9e302525d185bb08c8b9f5252ed98776902840199",vadFrames:589,vadClasses:7,vadLogitScale:256,vadLogits:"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",embeddingDim:192,embeddings:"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"},Sl=1767678870;function Cn(a){return Sl>>>(a&31)&1}function Ua(a){return Math.imul(a,1664525)+1013904223>>>0}function xn(a){return(a>>>8)/8388608-1}const dr=[[1.8959136,-.9767135,1.7876886,-.9652744,1.1166338,-.9427965],[1.9654763,-.9767135,1.2225499,-.9652744,.7361024,-.9427965],[1.9628756,-.9767135,1.8513997,-.9652744,1.2378481,-.9427965],[1.9339196,-.9767135,1.4739439,-.9652744,1.0915401,-.9427965],[1.9272658,-.9767135,1.859027,-.9652744,1.1352736,-.9427965]],Cl=[1,.5,.25],xl=16e3;class Is{constructor(e,t,r){this.state=e,this.lowPitch=t,this.pitchRange=r,this.pitch=t,this.pitchTarget=t}state;lowPitch;pitchRange;coefficients=new Float64Array(dr[0]);targets=new Float64Array(dr[0]);history=new Float64Array(6);remaining=0;voiced=!1;pitch;pitchTarget;phase=0;gain=0;gainTarget=0;next(){if(this.remaining===0){this.state=Ua(this.state);const n=this.state>>>28;this.voiced=n>=3,this.remaining=this.voiced?1900+(this.state>>>12&4095):3200+(this.state>>>12&8191),this.targets.set(dr[(this.state>>>8&15)%5]),this.pitchTarget=this.lowPitch+(this.state>>>4&15)/15*this.pitchRange,this.gainTarget=this.voiced?.5+(this.state>>>20&255)/255*.5:0}this.remaining-=1;const e=this.remaining<640?0:this.gainTarget;this.gain+=(e-this.gain)*.006,this.pitch+=(this.pitchTarget-this.pitch)*5e-4,this.phase+=this.pitch/xl,this.phase>=1&&(this.phase-=1);let t=0;if(this.phase<.6){const n=this.phase/.6;t=10*n*(1-n)}else this.phase<.72&&(t=-8.333333);this.state=Ua(this.state),t+=xn(this.state)*.15;let r=0;for(let n=0;n<3;n+=1){const s=n*2,i=s+1;this.coefficients[s]=this.coefficients[s]+(this.targets[s]-this.coefficients[s])*.003,this.coefficients[i]=this.coefficients[i]+(this.targets[i]-this.coefficients[i])*.003;const o=t+this.coefficients[s]*this.history[s]+this.coefficients[i]*this.history[i];this.history[i]=this.history[s],this.history[s]=o,r+=o*Cl[n]}return r*this.gain*4e-4}}function Ml(a,e){const t=new Float32Array(e),r=new Is(a===0?305419896:2654435769,a===0?95:120,50),n=new Is(a===0?253635900:1985229328,a===0?190:210,70),s=Math.floor(e*(a===0?.35:.2)),i=Math.floor(e*(a===0?.7:.55));let o=a===0?610839776:324508639;for(let u=0;u<e;u+=1){o=Ua(o);let c=xn(o)*2e-4+r.next();u>=s&&u<i&&(c+=n.next()*.8),t[u]=c}return t}function $l(a,e,t){let r=a===0?195939070:1592594996;const n=new Float64Array(e*t),s=new Float64Array(t);for(let o=0;o<e;o+=1)for(let u=0;u<t;u+=1)r=Ua(r),s[u]=.85*s[u]+xn(r),n[o*t+u]=s[u];const i=new Float32Array(e*t);for(let o=0;o<t;o+=1){const u=Math.max(o-1,0),c=Math.min(o+1,t-1),l=new Float64Array(e);let f=0;for(let p=0;p<e;p+=1){const h=p*t;l[p]=.5*n[h+o]+.25*(n[h+u]+n[h+c]),f+=l[p]}const d=f/e;for(let p=0;p<e;p+=1)i[p*t+o]=(l[p]-d)*3.5}return i}function io(a,e,t){const r=[t(0),t(1)],n=new Float32Array(a*e);for(let s=0;s<a;s+=1)n.set(r[Cn(s)],s*e);return n}function Ll(a,e){return io(a,e,t=>Ml(t,e))}function Tl(a,e,t){return io(a,e*t,r=>$l(r,e,t))}function oo(a){const e=atob(a),t=new Uint8Array(e.length);for(let r=0;r<e.length;r+=1)t[r]=e.charCodeAt(r);return t}function Dl(a=aa){const e=new Int16Array(oo(a.vadLogits).buffer),t=new Float32Array(e.length);for(let r=0;r<e.length;r+=1)t[r]=e[r]/a.vadLogitScale;return t}function Rl(a=aa){return new Float32Array(oo(a.embeddings).buffer)}const qt={vadMeanAbsolute:.15,vadMaximumAbsolute:2,vadFlippedFrames:.03,embeddingCosine:.995,embeddingNorm:.05};function Il(a,e,t=aa){const{vadFrames:r,vadClasses:n}=t,s=r*n;if(a.length!==e*s)return{ok:!1,detail:`output has ${a.length} values`};const i=Dl(t);let o=0,u=0,c=0,l=!0;for(let d=0;d<e;d+=1){const p=Cn(d)*s,h=d*s;let g=0,A=0;for(let m=0;m<r;m+=1){let _=0,w=0;for(let b=0;b<n;b+=1){const y=m*n+b,E=a[h+y];Number.isFinite(E)||(l=!1);const v=Math.abs(E-i[p+y]);g+=v,v>u&&(u=v),E>a[h+m*n+_]&&(_=b),i[p+y]>i[p+m*n+w]&&(w=b)}_!==w&&(A+=1)}o=Math.max(o,g/s),c=Math.max(c,A/r)}return{ok:l&&o<=qt.vadMeanAbsolute&&u<=qt.vadMaximumAbsolute&&c<=qt.vadFlippedFrames,detail:l?`mean error ${o.toFixed(3)}, largest ${u.toFixed(2)}, ${(c*100).toFixed(1)}% frames changed`:"non-finite output"}}function Ul(a,e,t=aa){const r=t.embeddingDim;if(a.length!==e*r)return{ok:!1,detail:`output has ${a.length} values`};const n=Rl(t);let s=1,i=0,o=!0;for(let c=0;c<e;c+=1){const l=Cn(c)*r;let f=0,d=0,p=0;for(let g=0;g<r;g+=1){const A=a[c*r+g],m=n[l+g];Number.isFinite(A)||(o=!1),f+=A*m,d+=A*A,p+=m*m}const h=f/Math.sqrt(d*p);s=Math.min(s,Number.isNaN(h)?-1:h),i=Math.max(i,Math.abs(Math.sqrt(d/p)-1))}return{ok:o&&s>=qt.embeddingCosine&&i<=qt.embeddingNorm,detail:o?`cosine ${s.toFixed(4)}, length off by ${(i*100).toFixed(1)}%`:"non-finite output"}}function Nl(a,e=aa){const t=r=>a.sources[r]?.weightsSha256;return{vad:t("pyannoteSegmentation")===e.vadSourceSha256&&a.models.vad.outputFrames===e.vadFrames&&a.models.vad.outputClasses===e.vadClasses,embedding:t("campplus")===e.embeddingSourceSha256&&a.models.embedding.embeddingDimension===e.embeddingDim}}function Fl(a,e){if(a.precision==="float16")return a.subgroups?{precision:"float16",subgroups:!1}:e==="auto"?{precision:"float32",subgroups:!1}:void 0}class Mn extends Error{constructor(e,t,r,n){super(`This GPU computes the ${e==="vad"?"voice-activity":"speaker-embedding"} model incorrectly at ${t}${r?" with subgroups":""} (${n})`),this.model=e,this.precision=t,this.subgroups=r,this.name="WebGpuSelfCheckError"}model;precision;subgroups}const zl=4,Ol=4,Gl=500,Wl=8e3,ql=3e4;class uo extends Error{attempts;lastError;constructor(e,t){const r=t.status===void 0?"":` (HTTP ${t.status})`,n=t.detail===void 0?"":`: ${t.detail}`;super(`Model loading failed after ${e} attempts; last failure was during ${t.phase} for ${t.url}${r}${n}`,{cause:t}),this.name="ModelLoadRetryExhaustedError",this.attempts=e,this.lastError=t}}async function Ql(a,e={}){const t=Hl(e),r=e.fetch??globalThis.fetch.bind(globalThis);let n=1;for(;;){Or(e.signal);const s=new Zo(r,{attempt:n,...e.signal===void 0?{}:{signal:e.signal},now:t.now}),i={number:n,fetch:s.fetch,cancel:o=>s.cancel(o)};try{return await a(i)}catch(o){if(await s.cancel(o),await e.cleanup?.(o),Or(e.signal),e.recover?.(o)===!0)continue;if(!(o instanceof ut)||!o.retryable)throw o;if(n>=t.maxAttempts)throw new uo(n,o);const u=jl(o,n,t);e.onRetry?.({attempt:n,nextAttempt:n+1,maxAttempts:t.maxAttempts,delayMs:u,error:o}),await t.sleep(u,e.signal),n+=1}}}function Hl(a){const e=Vl(a.maxAttempts??zl,"maxAttempts",1,Ol),t=pr(a.baseDelayMs??Gl,"baseDelayMs"),r=pr(a.maxDelayMs??Wl,"maxDelayMs"),n=pr(a.maxRetryAfterMs??ql,"maxRetryAfterMs");if(r<t)throw new RangeError("maxDelayMs must be greater than or equal to baseDelayMs");return{maxAttempts:e,baseDelayMs:t,maxDelayMs:r,maxRetryAfterMs:n,random:a.random??Math.random,now:a.now??Date.now,sleep:a.sleep??Yl}}function jl(a,e,t){const r=Math.min(t.maxDelayMs,t.baseDelayMs*2**(e-1)),n=Math.min(1,Math.max(0,t.random())),s=r*(.5+n*.5),i=a.retryAfterMs===void 0?0:Math.min(a.retryAfterMs,t.maxRetryAfterMs);return Math.round(Math.max(s,i))}async function Yl(a,e){Or(e),a!==0&&await new Promise((t,r)=>{const n=setTimeout(i,a),s=()=>{clearTimeout(n),e?.removeEventListener("abort",s),r(e?.reason??new DOMException("The operation was aborted","AbortError"))};function i(){e?.removeEventListener("abort",s),t()}e?.addEventListener("abort",s,{once:!0}),e?.aborted&&s()})}function Or(a){if(a?.aborted)throw a.reason??new DOMException("The operation was aborted","AbortError")}function Vl(a,e,t,r){if(!Number.isSafeInteger(a)||a<t||a>r)throw new RangeError(`${e} must be an integer from ${t} through ${r}`);return a}function pr(a,e){if(!Number.isFinite(a)||a<0)throw new RangeError(`${e} must be a non-negative finite number`);return a}class Kl extends Error{constructor(e){super(`The GPU device was lost while preparing the models${e===""?"":` (${e})`}`),this.name="WebGpuDeviceLostError"}}class st{constructor(e,t,r,n,s,i,o,u,c,l){this.vadDevice=e,this.embeddingDevice=t,this.manifest=r,this.vadVariant=n,this.embeddingVariant=s,this.precision=i,this.loadElapsedMs=c,this.selfCheck=l,this.vadBackend=o,this.embeddingBackend=u,this.embedding=u}vadDevice;embeddingDevice;manifest;vadVariant;embeddingVariant;precision;loadElapsedMs;released=!1;vadBackend;embeddingBackend;embedding;selfCheck;get knownGpuBufferBytes(){return(this.vadBackend?.gpuBufferBytes.totalOwned??0)+(this.embeddingBackend?.gpuBufferBytes.total??0)}get vad(){this.ensureNotReleased();const e=this.vadBackend;if(e===void 0)throw new Error("The pyannote VAD stage has not been prepared");return e}static async load(e,t,r={}){return await co(e,r,(n,s,i)=>st.loadOnce(e,t,r,n,s,i))}static async loadOnce(e,t,r,n,s,i){r.onProgress?.({stage:"manifest",message:"Loading model manifest"});const o=n?.fetch??i.fetch,u=await vi(e,r.manifestIntegrity,o),c=8,l=r.warmupRuns??1,f=r.selfCheck===!1?{vad:!1,embedding:!1}:Nl(u),d={};let p,h,g,A,m,_=!0;const w=b=>{b.lost.then(y=>{_&&(m??=y)})};try{const b=await Ns(t),y=await Ns(t),E=tf([b,y],r.precision??"auto"),v=Ei(e,u,E),P=Pi(e,u,E);n?.registerAssets(lo(v,P));const k=r.subgroups!==!1;p=await Fs(b,E,k),h=await Fs(y,E,k),w(p),w(h);const S=Jl(v),C=async()=>{r.onProgress?.({stage:"vad",message:`Loading pyannote segmentation B${c}`});const I=await Sn.create(p,v,S,O=>r.onProgress?.({stage:"vad",message:`Pyannote: ${O}`}),o);if(g=I,l>0){r.onProgress?.({stage:"warmup",message:"Compiling pyannote WebGPU kernels"});const O=await Xl(I,l,f.vad,E);O!==void 0&&(d.vad=O)}return I},L=async()=>{r.onProgress?.({stage:"embedding",message:`Loading CAM++ embedding B${P.batchSize}`});const I=await gn.create(h,P,O=>r.onProgress?.({stage:"embedding",message:`CAM++: ${O}`}),o);if(A=I,l>0){r.onProgress?.({stage:"warmup",message:"Compiling CAM++ WebGPU kernels"});const O=await Zl(I,l,f.embedding,E,h);O!==void 0&&(d.embedding=O)}return I},z=C(),pe=L();let R,T;try{[R,T]=await Promise.all([z,pe])}catch(I){throw await i.cancel(I),await Promise.allSettled([z,pe]),I}return _=!1,new st(p,h,u,v,P,E,R,T,performance.now()-s,d)}catch(b){throw await Promise.allSettled([g?.release(),A?.release()]),await Us(p,h),_=!1,p?.destroy(),h?.destroy(),m!==void 0?new Kl(m.message):b}}async release(){if(this.released)return;this.released=!0;const e=this.vadBackend,t=this.embeddingBackend;this.vadBackend=void 0,this.embeddingBackend=void 0,await Promise.allSettled([e?.release(),t?.release()]),await Us(this.vadDevice,this.embeddingDevice),this.vadDevice.destroy(),this.embeddingDevice.destroy()}ensureNotReleased(){if(this.released)throw new Error("Browser model set has been released")}}async function co(a,e,t){const r=performance.now();let n;const s=e.manifestIntegrity===void 0?void 0:new du({url:a,byteLength:e.manifestIntegrity.byteLength,sha256:e.manifestIntegrity.sha256},{fetch:(o,u)=>{if(n===void 0)throw new Error("The model fetch attempt has not started");return n(o,u)}});let i=0;try{return await Ql(async o=>(n=o.fetch,await t(s,r,o)),{...e.retry,...e.signal===void 0?{}:{signal:e.signal},cleanup:async o=>{await s?.cancelInFlight(o),await e.retry?.cleanup?.(o)},recover:o=>s!==void 0&&s.consumeCacheCorruption()&&i<s.maximumCorruptionRetries?(i+=1,e.onProgress?.({stage:"manifest",message:"Replacing a damaged cached model asset"}),!0):e.retry?.recover?.(o)??!1,onRetry:o=>{const u=Math.max(.1,o.delayMs/1e3).toFixed(1);e.onProgress?.({stage:"manifest",message:`Temporary model ${o.error.phase} failure; retrying in ${u}s (attempt ${o.nextAttempt} of ${o.maxAttempts})`}),e.retry?.onRetry?.(o)}})}finally{n=void 0,await s?.settle()}}async function Us(...a){await Promise.allSettled(a.flatMap(e=>e===void 0?[]:[e.queue.onSubmittedWorkDone()]))}async function Xl(a,e,t,r){if(e<=0)return;let n;if(t){const i=Il(await a.run(Ll(a.batchSize,a.chunkSamples)),a.batchSize);if(!i.ok)throw new Mn("vad",r,!1,i.detail);n=i.detail}const s=new Float32Array(a.batchSize*a.chunkSamples);for(let i=t?1:0;i<e;i+=1)await a.run(s);return n}function Jl(a){return{frontendMetadata:a.directWebGpu.frontendMetadata,tailMetadata:a.directWebGpu.tailMetadata}}function lo(a,e){return[a.directWebGpu.frontendMetadata,a.directWebGpu.frontendWeights,a.metadata,a.weights,a.directWebGpu.tailMetadata,a.directWebGpu.tailWeights,e.metadata,e.weights]}async function Zl(a,e,t,r,n){if(e<=0)return;let s;if(t){const o=Ul(await a.run(Tl(a.batchSize,a.frames,a.featureDim)),a.batchSize);if(!o.ok)throw new Mn("embedding",r,await Ui(n),o.detail);s=o.detail}const i=new Float32Array(a.batchSize*a.frames*a.featureDim);for(let o=t?1:0;o<e;o+=1)await a.run(i);return s}async function Ns(a){const e=await a.requestAdapter({powerPreference:"high-performance"});if(e===null)throw new Error("No high-performance WebGPU adapter is available");return e}async function Fs(a,e="float16",t=!0){if(e==="float16"&&!a.features.has("shader-f16"))throw new Error("Direct WebGPU inference requires shader-f16 support");return await a.requestDevice({...e==="float16"?{requiredFeatures:ef(a,t)}:{},requiredLimits:{maxBufferSize:a.limits.maxBufferSize,maxStorageBufferBindingSize:a.limits.maxStorageBufferBindingSize,maxComputeWorkgroupStorageSize:a.limits.maxComputeWorkgroupStorageSize,maxComputeInvocationsPerWorkgroup:a.limits.maxComputeInvocationsPerWorkgroup,maxComputeWorkgroupSizeX:a.limits.maxComputeWorkgroupSizeX,maxComputeWorkgroupsPerDimension:a.limits.maxComputeWorkgroupsPerDimension}})}function ef(a,e){return e&&a.features.has("subgroups")?["shader-f16","subgroups"]:["shader-f16"]}function tf(a,e="auto"){if(e==="float32")return"float32";const t=a.every(r=>r.features.has("shader-f16"));if(e==="float16"&&!t)throw new Error("This WebGPU adapter does not support shader-f16");return t?"float16":"float32"}const af=256,rf=32768,nf=1,sf=2,zs=8,Os=32,of=["_initialize","nn_alloc","nn_pack_rows","nn_pack_campplus","nn_pack_lstm","nn_campplus_create","nn_vad_create","nn_prepare","nn_job_begin","nn_job_run"];function uf(){return new WebAssembly.Memory({initial:af,maximum:rf,shared:!0})}async function cf(a,e,t){const n=(await WebAssembly.instantiate(a,{env:{memory:e}})).exports;if(!(n.__stack_pointer instanceof WebAssembly.Global)||of.some(s=>typeof n[s]!="function"))throw new Error("The CPU inference module has an invalid ABI");return n._initialize(),n}class lf{constructor(e,t){this.memory=e,this.exports=t}memory;exports;staging=0;stagingBytes=0;alloc(e){const t=this.exports.nn_alloc(e)>>>0;if(t===0)throw new Error(`CPU inference could not allocate ${e} bytes`);return t}floats(e,t){return new Float32Array(this.memory.buffer,e,t)}stage(e){return e.byteLength>this.stagingBytes&&(this.stagingBytes=Math.max(e.byteLength,4*1024*1024),this.staging=this.alloc(this.stagingBytes)),new Uint8Array(this.memory.buffer,this.staging,e.byteLength).set(e),this.staging}keepFloats(e,t=e.length){const r=this.alloc(Math.max(t,e.length)*4);return this.floats(r,e.length).set(e),r}keepTable(e){const t=this.alloc(e.length*4);return new Int32Array(this.memory.buffer,t,e.length).set(e),t}checked(e,t){if(!(e>>>0))throw new Error(`CPU inference could not allocate ${t}`);return e>>>0}}const gr=150,mr=80,ff=32;function fo(a,e){const t=a??e;if(!Number.isSafeInteger(t)||t<0||t>e)throw new RangeError(`Active batch items must be an integer from 0 to ${e}`);return t}class hf{constructor(e){this.engine=e,this.batchSize=Math.min(ff,e.threads*zs),this.input=e.kernel.alloc(this.batchSize*ee*4),this.output=e.kernel.alloc(this.batchSize*de*Ee*4)}engine;chunkSamples=ee;outputFrames=de;outputClasses=Ee;batchSize;input;output;async run(e,t){const r=this.batchSize*ee;if(e.length!==r)throw new RangeError(`VAD input has ${e.length} values; expected ${r}`);const n=fo(t,this.batchSize),s=this.engine.kernel;s.floats(this.input,n*ee).set(e.subarray(0,n*ee));const i=Math.max(1,Math.min(zs,Math.ceil(n/this.engine.threads)));await this.engine.run(nf,n,i,this.input,this.output);const o=new Float32Array(this.batchSize*de*Ee);return o.set(s.floats(this.output,n*de*Ee)),o}}class df{constructor(e,t,r){this.engine=e,this.batchSize=t,this.embeddingDim=r,this.input=e.kernel.alloc(t*gr*mr*4),this.output=e.kernel.alloc(t*r*4)}engine;batchSize;embeddingDim;frames=gr;featureDim=mr;input;output;async run(e,t){const r=gr*mr;if(e.length!==this.batchSize*r)throw new RangeError(`CAM++ input has ${e.length} values; expected ${this.batchSize*r}`);const n=fo(t,this.batchSize),s=this.engine.kernel;s.floats(this.input,n*r).set(e.subarray(0,n*r)),await this.engine.run(sf,n,1,this.input,this.output);const i=new Float32Array(this.batchSize*this.embeddingDim);return i.set(s.floats(this.output,n*this.embeddingDim)),i}}const Gs=262144,pf=16;function gf(){const a=typeof navigator>"u"?1:navigator.hardwareConcurrency,e=Number.isSafeInteger(a)&&a>0?a:1;return Math.min(e,pf)}async function mf(a){const e=await fetch(a);if(!e.ok)throw new Error(`CPU inference module failed with HTTP ${e.status}`);if(typeof WebAssembly.compileStreaming=="function")try{return await WebAssembly.compileStreaming(e.clone())}catch{}return await WebAssembly.compile(await e.arrayBuffer())}class $n{constructor(e,t,r,n){this.module=e,this.workerUrl=t,this.kernel=r,this.threads=n}module;workerUrl;kernel;threads;workers=[];queue=Promise.resolve();nextJobId=1;failure;disposed=!1;static async create(e){const t=e.threads??gf();if(!Number.isSafeInteger(t)||t<1||t>Os)throw new RangeError(`CPU inference thread count must be an integer from 1 to ${Os}`);const r=await mf(e.wasmUrl),n=uf(),s=await cf(r,n);return new $n(r,e.workerUrl,new lf(n,s),t)}get heapBytes(){return this.kernel.memory.buffer.byteLength}async start(){if(this.workers.length>0)throw new Error("CPU inference already started");const e=this.kernel.exports.nn_prepare(this.threads);if(e!==0)throw new Error(`CPU inference could not allocate its scratch memory (${e})`);const t=Array.from({length:this.threads},()=>this.kernel.alloc(Gs)+Gs);try{await Promise.all(t.map((r,n)=>{const s=new Worker(this.workerUrl,{type:"module",name:`senko-nn-${n}`});return this.workers.push(s),new Promise((i,o)=>{s.onmessage=u=>{u.data.type==="started"?i():o(new Error(u.data.error??"CPU inference thread failed to start"))},s.onerror=u=>{o(new Error(u.message||"CPU inference thread failed to start"))},s.postMessage({type:"start",module:this.module,memory:this.kernel.memory,stackTop:r,thread:n})})}))}catch(r){throw this.dispose(),r}}run(e,t,r,n,s){const i=this.queue.then(()=>this.runNow(e,t,r,n,s));return this.queue=i.catch(()=>{}),i}async runNow(e,t,r,n,s){if(this.disposed)throw new Error("CPU inference has been released");if(this.failure!==void 0)throw this.failure;if(t===0)return;if(this.kernel.exports.nn_job_begin(e,t,r,n,s)!==0)throw new Error("CPU inference rejected a job");const i=this.nextJobId++,o=this.workers.slice(0,Math.min(this.workers.length,Math.ceil(t/r)));try{await Promise.all(o.map(u=>new Promise((c,l)=>{u.onmessage=f=>{f.data.type==="done"&&f.data.jobId===i?c():l(new Error(f.data.error??"CPU inference thread failed"))},u.onerror=f=>{l(new Error(f.message||"CPU inference thread failed"))},u.postMessage({type:"run",jobId:i})})))}catch(u){throw this.failure=u instanceof Error?u:new Error(String(u)),this.terminate(),this.failure}}terminate(){for(const e of this.workers)e.terminate();this.workers=[]}dispose(){this.disposed=!0,this.terminate()}}const ho=8,xa=128,Je=4*xa;function bt(a,e){return Math.ceil(a/e)*e}function At(a,e,t,r){if(e%4!==0||t%4!==0||e+t>a.byteLength)throw new Error(`${r} lies outside its model file`);return new Float32Array(a,e,t/4)}function Gr(a){return new Uint8Array(a.buffer,a.byteOffset,a.byteLength)}function _f(a){if(a.contract.internalDtype!=="float32")throw new Error("CPU inference needs the FP32 CAM++ package");return new Map(a.sections.map(e=>[e.id,e]))}function Af(a,e,t){const r=_f(e),n=(g,A)=>{const m=r.get(g);if(m===void 0||m.layout!==A||m.dtype!=="float32")throw new Error(`CAM++ package section ${g} is missing or not ${A}`);return m},s=g=>At(t,g.byteOffset,g.byteLength,`CAM++ section ${g.id}`),i=(g,A=0)=>{const m=n(g.weight,"K_O4_I4_I_O"),[_,w,...b]=m.logicalShape,y=b.reduce((S,C)=>S*C,1),E=y*bt(_,4)*bt(w,4),v=s(m);if(v.length!==E||A>0&&w%A!==0)throw new Error(`CAM++ package section ${m.id} has an unexpected size`);const P=a.checked(a.exports.nn_pack_campplus(a.stage(Gr(v)),_,w,y,A),m.id),k=s(n(g.bias,"O4"));if(k.length<_)throw new Error(`CAM++ package section ${g.bias} is too short`);return[P,a.keepFloats(k.subarray(0,_),bt(_,ho)),y*w,_]},o=(g,A)=>{const m=s(n(g,"C4_SCALE_SHIFT"));if(m.length!==bt(A,4)*2)throw new Error(`CAM++ package section ${g} has an unexpected size`);return a.keepFloats(m)},u=e.fusedProgram,c=e.contract.outputShape[1];if(u.headConvolutions.length!==12||u.blocks.length!==3)throw new Error("CPU inference does not know this CAM++ topology");const l=[c,1];for(const g of u.headConvolutions)l.push(...i(g));const f=i(u.tdnn,10);l.push(...f);let d=f[3];u.blocks.forEach((g,A)=>{const m=u.transits[A],_=g.layers[0];if(_.inputChannels!==d)throw new Error(`CAM++ ${g.id} does not continue the previous stage`);l.push(g.layers.length,_.inputChannels,_.localDilation,m.epilogue==="relu"?1:0);for(const b of g.layers){if(b.inputChannels!==d||b.bottleneckChannels!==128||b.outputChannels!==32||b.frames!==75||b.localDilation!==_.localDilation)throw new Error(`CPU inference does not know CAM++ layer ${b.id}`);l.push(o(b.preactivationAffine,d),...i(b.bottleneck),...i(b.local),...i(b.attention1),...i(b.attention2)),d+=b.outputChannels}l.push(o(m.preactivationAffine,d));const w=i(m.pointwise);if(w[2]!==d||w[3]!==d/2)throw new Error(`CPU inference does not know CAM++ ${m.id}`);l.push(...w),d=w[3]});const p=i(u.finalDense);if(p[2]!==d*2||p[3]!==c)throw new Error("CPU inference does not know the CAM++ output layer");l.push(...p,o(u.finalOutputAffine,c));const h=a.exports.nn_campplus_create(a.keepTable(l),l.length);if(h!==0)throw new Error(`CPU CAM++ rejected its model (${h})`);return c}function wf(a,e){const{frontend:t,frontendBinary:r,lstm:n,lstmBinary:s,tail:i,tailBinary:o}=e;if(t.contract.weightDtype!=="float32"||n.weightPrecision!=="float32"||i.weightPrecision!=="float32")throw new Error("CPU inference needs the FP32 pyannote packages");const u=new Map(t.sections.map(g=>[g.id,g])),c=(g,A)=>{const m=u.get(g);if(m===void 0||m.layout!==A||m.dtype!=="float32")throw new Error(`pyannote frontend section ${g} is missing or not ${A}`);return At(r,m.byteOffset,m.byteLength,`pyannote frontend section ${g}`)},l=(g,A,m,_,w)=>{const b=bt(m,4);if(g.length!==A*b||_.length<m)throw new Error(`${w} has an unexpected size`);return[a.checked(a.exports.nn_pack_rows(a.stage(Gr(g)),A,b,m),w),a.keepFloats(_.subarray(0,m),bt(m,ho)),A,m]},f=[a.keepFloats(c("instance_norm:0:affine","C4_GAMMA_BETA"))];if([[80,1,251],[60,80,5],[60,60,5]].forEach(([g,A,m],_)=>{const w=u.get(`conv:${_}:weight`)?.logicalShape;if(w?.[0]!==g||w[1]!==A||w[2]!==m)throw new Error("CPU inference does not know this pyannote frontend");f.push(...l(c(`conv:${_}:weight`,"K_I_O4_O"),m*A,g,c(`conv:${_}:bias`,"O4"),`pyannote frontend convolution ${_}`),a.keepFloats(c(`instance_norm:${_+1}:affine`,"C4_GAMMA_BETA")))}),n.layers.length!==4)throw new Error("CPU inference does not know this pyannote LSTM");for(const g of n.layers)for(const A of g.directions){const{matrix:m,bias_ih:_,bias_hh:w}=A.tensors,b=A.input_size+xa,y=At(s,m.offset_bytes,m.length_bytes,"pyannote LSTM matrix");if(y.length!==Je*b||A.input_size%4!==0)throw new Error("pyannote LSTM matrix has an unexpected size");const E=a.stage(Gr(y)),v=a.checked(a.exports.nn_pack_lstm(E,b,0,A.input_size),"pyannote LSTM input weights"),P=a.checked(a.exports.nn_pack_lstm(E,b,A.input_size,xa),"pyannote LSTM recurrent weights"),k=At(s,_.offset_bytes,_.length_bytes,"pyannote LSTM bias"),S=At(s,w.offset_bytes,w.length_bytes,"pyannote LSTM bias");if(k.length!==Je||S.length!==Je)throw new Error("pyannote LSTM bias has an unexpected size");const C=new Float32Array(Je);for(let L=0;L<Je;L+=1)C[L]=k[L]+S[L];f.push(v,a.keepFloats(C),A.input_size,Je,P,0,xa,Je)}const p=(g,A)=>{const m=i.sections.get(g);if(m===void 0||m.layout!==A||m.dtype!=="float32")throw new Error(`pyannote tail section ${g} is missing or not ${A}`);return At(o,m.byteOffset,m.byteLength,`pyannote tail section ${g}`)};for(let g=0;g<3;g+=1){const A=i.sections.get(`linear:${g}:weight`)?.logicalShape;if(A===void 0||A.length!==2)throw new Error("CPU inference does not know this pyannote tail");f.push(...l(p(`linear:${g}:weight`,"I_O4_O"),A[0],A[1],p(`linear:${g}:bias`,"O4"),`pyannote tail layer ${g}`))}const h=a.exports.nn_vad_create(a.keepTable(f),f.length);if(h!==0)throw new Error(`CPU pyannote rejected its model (${h})`)}class Na{constructor(e,t,r,n,s){this.engine=e,this.manifest=t,this.vad=r,this.embedding=n,this.loadElapsedMs=s}engine;manifest;vad;embedding;loadElapsedMs;precision="float32";knownGpuBufferBytes=0;released=!1;get threads(){return this.engine.threads}get heapBytes(){return this.engine.heapBytes}static async load(e,t,r={}){return await co(e,r,(n,s,i)=>Na.loadOnce(e,t,r,n,s,i))}static async loadOnce(e,t,r,n,s,i){r.onProgress?.({stage:"manifest",message:"Loading model manifest"});const o=n?.fetch??i.fetch,u=await vi(e,r.manifestIntegrity,o),c=Ei(e,u,"float32"),l=Pi(e,u,"float32");n?.registerAssets(lo(c,l));let f;try{r.onProgress?.({stage:"vad",message:"Loading pyannote segmentation for the CPU"}),r.onProgress?.({stage:"embedding",message:"Loading CAM++ embedding for the CPU"});const d=C=>bf(C,o),p=Promise.all([$n.create(t),d(c.directWebGpu.frontendMetadata),d(c.directWebGpu.frontendWeights),d(c.metadata),d(c.weights),d(c.directWebGpu.tailMetadata),d(c.directWebGpu.tailWeights),d(l.metadata),d(l.weights)]);let h;try{h=await p}catch(C){throw await i.cancel(C),await p.then(([L])=>L.dispose(),()=>{}),C}const[g,A,m,_,w,b,y,E,v]=h;f=g,wf(f.kernel,{frontend:Vi(_r(A)),frontendBinary:m,lstm:Yi(_,w.byteLength),lstmBinary:w,tail:to(_r(b)),tailBinary:y});const P=Af(f.kernel,Li(_r(E)),v);if(P!==u.models.embedding.embeddingDimension)throw new Error("The CAM++ package does not match the model manifest");r.onProgress?.({stage:"warmup",message:`Starting ${f.threads} CPU inference threads`});const k=new hf(f),S=new df(f,l.batchSize,P);if(await f.start(),(r.warmupRuns??1)>0){const C=Math.min(f.threads,S.batchSize),L=await S.run(new Float32Array(S.batchSize*S.frames*S.featureDim),C);if(await k.run(new Float32Array(k.batchSize*k.chunkSamples),Math.min(f.threads,k.batchSize)),!L.subarray(0,C*P).every(Number.isFinite))throw new Error("CPU inference produced non-finite embeddings")}return new Na(f,u,k,S,performance.now()-s)}catch(d){throw f?.dispose(),d}}async release(){this.released||(this.released=!0,this.engine.dispose())}}function _r(a){return JSON.parse(new TextDecoder().decode(a))}async function bf(a,e){const t=await e(a.url);if(!t.ok)throw new Error(`Model file ${a.url} failed with HTTP ${t.status}`);const r=Si(t),n=await t.arrayBuffer();if(n.byteLength!==a.byteLength)throw n.byteLength<a.byteLength?Bt(a.url,n.byteLength,a.byteLength):new Error(`Model file ${a.url} has ${n.byteLength} bytes; expected ${a.byteLength}`);const s=a.sha256.toLowerCase();if(r?.byteLength===a.byteLength&&r.sha256===s)return n;const i=new Uint8Array(await crypto.subtle.digest("SHA-256",n));let o="";for(const u of i)o+=u.toString(16).padStart(2,"0");if(o!==s)throw new Error(`Model file ${a.url} SHA-256 mismatch: ${o}`);return n}const Ws=16e3,qs=400,Wr=160,it=80;class yf{constructor(e,t){this.fbank=t,this.source=e,this.cache=new Pf(e,this.stats)}fbank;stats={requestedSamples:0,decodedSamples:0,reusedSamples:0,peakCachedSamples:0,windows:0};source;cache;previousWindow;async*extract(e){for await(const t of e){kf(t);const r=await this.source.clipEnd(t.startSample+t.sampleCount),n=Math.max(0,r-t.startSample),s=await this.cache.get(t.startSample,n),i=this.reusableFrameShift(t.startSample,n),o=this.fbank.compute(s,i===0?void 0:{reusableFrameShift:i});this.previousWindow={startSample:t.startSample,sampleCount:n},this.stats.windows+=1,yield{request:t,actualSampleCount:n,features:o}}}dispose(){this.previousWindow=void 0,this.cache.dispose(),this.fbank.dispose?.()}reusableFrameShift(e,t){const r=this.previousWindow;if(r===void 0||r.sampleCount!==t)return 0;const n=e-r.startSample;return n<=0||n>=t||n%Wr!==0?0:n/Wr}}function vf(a,e,t){if(!Number.isFinite(a)||!Number.isFinite(e)||e<a)throw new RangeError("window seconds must be finite and non-decreasing");const r=Math.fround(a),n=Math.fround(e),s=Math.max(0,Math.trunc(Math.fround(r*Ws))),i=Math.fround(n-r),o={startSample:s,sampleCount:Math.max(1,Math.trunc(Math.fround(i*Ws)))};return t===void 0?o:{...o,id:t}}function Ef(a){if(!Number.isSafeInteger(a)||a<0)throw new RangeError("sampleCount must be a non-negative safe integer");const e=Math.max(a,qs);return 1+Math.floor((e-qs)/Wr)}class Pf{constructor(e,t){this.reader=e,this.stats=t}reader;stats;startSample=0;samples=new Float32Array(0);validLength=0;async get(e,t){if(this.stats.requestedSamples+=t,t===0)return this.startSample=e,this.validLength=0,this.samples.subarray(0,0);const r=e+t,n=this.startSample+this.validLength,s=Math.max(e,this.startSample),i=Math.min(r,n),o=i>s,u=o?i-s:0;if(this.samples.length<t){const p=new Float32Array(t);if(o){const h=s-this.startSample,g=s-e;p.set(this.samples.subarray(h,h+u),g)}this.samples=p}else if(o){const p=s-this.startSample,h=s-e;this.samples.copyWithin(h,p,p+u)}let c=0;const l=o?s-e:0;l>0&&(c+=await this.reader.readSamplesInto(e,this.samples,0,l));const f=o?i:e,d=r-f;return d>0&&(c+=await this.reader.readSamplesInto(f,this.samples,f-e,d)),this.stats.decodedSamples+=c,this.stats.reusedSamples+=u,this.stats.peakCachedSamples=Math.max(this.stats.peakCachedSamples,t),this.startSample=e,this.validLength=t,this.samples.subarray(0,t)}dispose(){this.startSample=0,this.validLength=0,this.samples=new Float32Array(0)}}function kf(a){if(!Number.isSafeInteger(a.startSample)||a.startSample<0)throw new RangeError("window startSample must be a non-negative safe integer");if(!Number.isSafeInteger(a.sampleCount)||a.sampleCount<1)throw new RangeError("window sampleCount must be a positive safe integer")}const _a=new Map;class Qt{exports;input;output;memoryStats;constructor(e){if(e._initialize(),e.fbank_init()!==1)throw new Error("Failed to initialize Senko FBank WebAssembly module");const t=e.fbank_max_samples(),r=e.fbank_max_frames(),n=e.fbank_bins();if(n!==it)throw new Error(`FBank WebAssembly module exposes ${n} bins; expected ${it}`);const s=e.fbank_input_ptr(),i=e.fbank_output_ptr();this.input=Qs(e.memory,s,t,"input"),this.output=Qs(e.memory,i,r*n,"output"),this.exports=e,this.memoryStats={heapBytes:e.memory.buffer.byteLength,inputCapacitySamples:t,outputCapacityFrames:r}}static async create(e){const t=await WebAssembly.instantiate(await Bf(e),{});return Qt.fromInstance(t)}static async fromBytes(e){const t=await WebAssembly.instantiate(e,{}),r=t instanceof WebAssembly.Instance?t:t.instance;return Qt.fromInstance(r)}compute(e,t){const r=this.requireExports(),n=this.input,s=this.output;if(n===void 0||s===void 0)throw new Error("WasmSenkoFbank has been disposed");if(e.length>this.memoryStats.inputCapacitySamples)throw new RangeError(`FBank input has ${e.length} samples; fixed WASM capacity is ${this.memoryStats.inputCapacitySamples}`);const i=Ef(e.length);if(i>this.memoryStats.outputCapacityFrames)throw new RangeError(`FBank output needs ${i} frames; fixed WASM capacity is ${this.memoryStats.outputCapacityFrames}`);const o=t?.reusableFrameShift??0;if(!Number.isInteger(o)||o<0)throw new RangeError("reusableFrameShift must be a non-negative integer");n.set(e);const u=r.fbank_compute(e.length,o);if(u!==i)throw new Error(`FBank WebAssembly computation failed (${u}); expected ${i} frames`);return{data:s.subarray(0,u*it),frameCount:u,binCount:it}}resetReuse(){this.requireExports().fbank_reset_reuse()}dispose(){this.exports!==void 0&&(this.exports.fbank_dispose(),this.input=void 0,this.output=void 0,this.exports=void 0)}static fromInstance(e){return new Qt(e.exports)}requireExports(){if(this.exports===void 0)throw new Error("WasmSenkoFbank has been disposed");return this.exports}}function Bf(a){const e=_a.get(a);if(e!==void 0)return e;const t=fetch(a).then(async r=>{if(!r.ok)throw new Error(`HTTP ${r.status} fetching FBank Wasm`);try{return await WebAssembly.compileStreaming(r.clone())}catch{return WebAssembly.compile(await r.arrayBuffer())}});return _a.set(a,t),t.catch(()=>{_a.get(a)===t&&_a.delete(a)}),t}function Qs(a,e,t,r){if(e%Float32Array.BYTES_PER_ELEMENT!==0)throw new Error(`Unaligned FBank WASM ${r} pointer ${e}`);const n=e+t*Float32Array.BYTES_PER_ELEMENT;if(e<0||t<0||n>a.buffer.byteLength)throw new Error(`FBank WASM ${r} arena is outside linear memory`);return new Float32Array(a.buffer,e,t)}const Ma=32e4;class Sf{constructor(e){this.blob=e,this.size=e.size}blob;size;reusableReadBufferBytes=Ma;reusable=new Uint8Array(Ma);consumeTail=Promise.resolve();async read(e,t){return qr(e,t,this.size,"byte"),this.blob.slice(e,e+t).arrayBuffer()}consume(e,t,r){qr(e,t,this.size,"byte");const n=this.consumeTail.then(()=>this.consumeUnlocked(e,t,r));return this.consumeTail=n.catch(()=>{}),n}async consumeUnlocked(e,t,r){if(t===0)return;const s=this.blob.slice(e,e+t).stream().getReader({mode:"byob"});let i=0;try{for(;i<t;){const o=await s.read(this.reusable),u=o.value;if(o.done||u===void 0||u.byteLength===0)throw new F(`short reusable Blob read: expected ${t} bytes, got ${i}`);if(u.byteOffset!==0||u.buffer.byteLength!==this.reusableReadBufferBytes||u.byteLength>t-i)throw new F("Chrome changed its reusable Blob BYOB contract");r(u),i+=u.byteLength,this.reusable=new Uint8Array(u.buffer)}await s.cancel()}finally{s.releaseLock(),this.reusable.byteLength===0&&(this.reusable=new Uint8Array(Ma))}}}class F extends Error{constructor(e){super(e),this.name="WavFormatError"}}const Fa=16e3,po=1,go=16,Pe=2,Cf=16e4;class Wa{constructor(e,t){this.source=e,this.info=t}source;info;static async open(e){const t=Lf(e)?e:new Sf(e),r=await Mf(t);return new Wa(t,r)}get sampleRate(){return this.info.sampleRate}get sampleCount(){return this.info.sampleCount}get reusableReadBufferBytes(){return Hs(this.source)?this.source.reusableReadBufferBytes:0}async readSamples(e,t){js(e,t);const r=Ys(e,t,this.info.sampleCount),n=new Float32Array(r);return await this.readSamplesInto(e,n),n}async readSamplesInto(e,t,r=0,n=t.length-r){if(js(e,n),!Number.isInteger(r)||r<0)throw new RangeError("targetOffset must be a non-negative integer");if(r+n>t.length)throw new RangeError("target range exceeds the destination array");const s=Ys(e,n,this.info.sampleCount);if(s===0)return 0;if(Hs(this.source))return await xf(this.source,this.info.dataOffset+e*Pe,s,t,r),s;let i=0;for(;i<s;){const o=Math.min(Cf,s-i),u=this.info.dataOffset+(e+i)*Pe,c=o*Pe,l=await this.source.read(u,c);if(l.byteLength!==c)throw new F(`short WAV read: expected ${c} bytes, got ${l.byteLength}`);const f=new DataView(l);for(let d=0;d<o;d+=1)t[r+i+d]=f.getInt16(d*Pe,!0)/32768;i+=o}return i}}async function xf(a,e,t,r,n){let s=0,i;if(await a.consume(e,t*Pe,o=>{let u=0;if(i!==void 0){const l=i|o[0]<<8;r[n+s]=(l>=32768?l-65536:l)/32768,s+=1,i=void 0,u=1}const c=new DataView(o.buffer,o.byteOffset,o.byteLength);for(;u+1<o.byteLength;u+=Pe)r[n+s]=c.getInt16(u,!0)/32768,s+=1;u<o.byteLength&&(i=o[u])}),i!==void 0||s!==t)throw new F(`reusable WAV read decoded ${s}/${t} samples`)}async function Mf(a){if(!Number.isSafeInteger(a.size)||a.size<12)throw new F("WAV is too small to contain a RIFF header");const e=await Ar(a,0,12);if(wr(e,0)!=="RIFF"||wr(e,8)!=="WAVE")throw new F("expected a RIFF/WAVE file");let t,r,n,s=12,i=0;for(;s+8<=a.size;){if(i>1e6)throw new F("unreasonable number of WAV chunks");i+=1;const u=await Ar(a,s,8),c=wr(u,0),l=u.getUint32(4,!0),f=s+8,d=a.size-f;if(l>d&&!(c==="data"&&l===0))throw new F(`WAV chunk ${c} extends past EOF`);if(c==="fmt "){if(l<16)throw new F("WAV fmt chunk is shorter than 16 bytes");const g=await Ar(a,f,16);t={audioFormat:g.getUint16(0,!0),channels:g.getUint16(2,!0),sampleRate:g.getUint32(4,!0),byteRate:g.getUint32(8,!0),blockAlign:g.getUint16(12,!0),bitsPerSample:g.getUint16(14,!0)}}else c==="data"&&(r=f,n=l===0?d:l);if(t!==void 0&&r!==void 0)break;const p=l+(l&1),h=f+p;if(!Number.isSafeInteger(h)||h<=s)throw new F("invalid WAV chunk size");s=h}if(t===void 0||r===void 0||n===void 0)throw new F("WAV must contain fmt and data chunks");if($f(t),n%Pe!==0)throw new F("PCM16 data chunk has an odd byte length");const o=n/Pe;return{sampleRate:Fa,channels:po,bitsPerSample:go,sampleCount:o,durationSeconds:o/Fa,dataOffset:r,dataByteLength:n}}function $f(a){if(a.audioFormat!==1)throw new F(`unsupported WAV encoding ${a.audioFormat}; expected integer PCM`);if(a.channels!==po)throw new F(`unsupported channel count ${a.channels}; expected mono`);if(a.sampleRate!==Fa)throw new F(`unsupported sample rate ${a.sampleRate}; expected 16000 Hz`);if(a.bitsPerSample!==go)throw new F(`unsupported bit depth ${a.bitsPerSample}; expected PCM16`);if(a.blockAlign!==Pe)throw new F(`invalid PCM16 block alignment ${a.blockAlign}`);if(a.byteRate!==Fa*Pe)throw new F(`invalid PCM16 byte rate ${a.byteRate}`)}async function Ar(a,e,t){qr(e,t,a.size,"byte");const r=await a.read(e,t);if(r.byteLength!==t)throw new F(`short WAV read: expected ${t} bytes, got ${r.byteLength}`);return new DataView(r)}function wr(a,e){return String.fromCharCode(a.getUint8(e),a.getUint8(e+1),a.getUint8(e+2),a.getUint8(e+3))}function Lf(a){return"read"in a&&typeof a.read=="function"}function Hs(a){return"consume"in a&&typeof a.consume=="function"&&"reusableReadBufferBytes"in a&&a.reusableReadBufferBytes===Ma}function qr(a,e,t,r){if(!Number.isSafeInteger(a)||a<0)throw new RangeError(`${r} offset must be a non-negative safe integer`);if(!Number.isSafeInteger(e)||e<0)throw new RangeError(`${r} length must be a non-negative safe integer`);if(a+e>t)throw new RangeError(`${r} range exceeds source size`)}function js(a,e){if(!Number.isSafeInteger(a)||a<0)throw new RangeError("startSample must be a non-negative safe integer");if(!Number.isSafeInteger(e)||e<0)throw new RangeError("sampleCount must be a non-negative safe integer")}function Ys(a,e,t){return a>=t?0:Math.min(e,t-a)}function Tf(a){const e=a.sampleCount;return{sampleRate:16e3,knownSampleCount:e,estimatedSampleCount:e,reusableReadBufferBytes:a.reusableReadBufferBytes,readSamplesInto:(t,r,n,s)=>a.readSamplesInto(t,r,n,s),clipEnd:async t=>Math.min(t,e),release:()=>{}}}function mo(a,e,t,r,n){const s=wo(a),i=[],o=new Set;for(const[c,l]of s)l>=n?i.push(c):o.add(c);if(o.size===0)return;if(i.length===0){a.fill(0);return}i.sort((c,l)=>c-l);const u=bo(a,e,t,r,i);yo(u,i.length,r);for(let c=0;c<t;c+=1){if(!o.has(a[c]))continue;const l=c*r,f=Df(e,l,r);let d=0,p=Number.NEGATIVE_INFINITY;for(let h=0;h<i.length;h+=1){const g=vo(e,l,u,h*r,r),A=f>0?g/f:0;A>p&&(p=A,d=h)}a[c]=i[d]}}function _o(a,e,t,r,n){for(;;){const s=[...wo(a).keys()].sort((d,p)=>d-p);if(s.length<=1)return;const i=bo(a,e,t,r,s);yo(i,s.length,r);let o=-1,u=-1,c=Number.NEGATIVE_INFINITY;for(let d=0;d<s.length;d+=1)for(let p=d+1;p<s.length;p+=1){const h=vo(i,d*r,i,p*r,r);h>c&&(c=h,o=d,u=p)}if(c<n)return;const l=s[o],f=s[u];for(let d=0;d<t;d+=1)a[d]===f&&(a[d]=l)}}function Ao(a){const e=[...new Set(a)].sort((r,n)=>r-n),t=new Map(e.map((r,n)=>[r,n]));for(let r=0;r<a.length;r+=1)a[r]=t.get(a[r])}function wo(a){const e=new Map;for(const t of a)e.set(t,(e.get(t)??0)+1);return e}function bo(a,e,t,r,n){const s=new Map;for(let u=0;u<n.length;u+=1)s.set(n[u],u);const i=new Float32Array(n.length*r),o=new Int32Array(n.length);for(let u=0;u<t;u+=1){const c=s.get(a[u]);if(c===void 0)continue;o[c]=o[c]+1;const l=u*r,f=c*r;for(let d=0;d<r;d+=1)i[f+d]=i[f+d]+e[l+d]}for(let u=0;u<n.length;u+=1){const c=1/o[u],l=u*r;for(let f=0;f<r;f+=1)i[l+f]=i[l+f]*c}return i}function yo(a,e,t){for(let r=0;r<e;r+=1){const n=r*t;let s=0;for(let o=0;o<t;o+=1){const u=a[n+o];s+=u*u}const i=s>0?1/Math.sqrt(s):0;for(let o=0;o<t;o+=1)a[n+o]=a[n+o]*i}}function vo(a,e,t,r,n){let s=0;for(let i=0;i<n;i+=1)s+=a[e+i]*t[r+i];return s}function Df(a,e,t){let r=0;for(let n=0;n<t;n+=1){const s=a[e+n];r+=s*s}return Math.sqrt(r)}const Eo=.012,Po=6,Rf=1,If=15,Uf=10,Nf=4,Ff=.875,zf=160;function Of(a,e,t,r={}){ko(a,e,t);const n=ah(r),s=ce();if(e===0)return new Int32Array;if(e<n.clusterLine){const b=new Int32Array(e);return n.onStats?.({count:e,dimension:t,retainedPerRow:0,undirectedEdgeCount:0,speakerCountBeforePostprocess:1,basisSize:0,affinityMs:0,eigensolverMs:0,kmeansMs:0,postprocessMs:0,totalMs:ce()-s,maximumEigenResidual:0,eigenvalues:[],avoidedDenseMatrixBytes:0,peakWorkingBytes:0}),b}const i=ce(),o=Gf(a,e,t,n.pValue,n.minPrunedNeighbors),u=ce()-i,c=ce(),l=Wf(o,e,n.minSpeakers,n.maxSpeakers,n.oracleSpeakerCount,zf),f=ce()-c,d=ce(),p=jf(l.values,e,l.dimension),h=ce()-d,g=ce();mo(p,a,e,t,n.minClusterSize),n.mergeThreshold!==null&&_o(p,a,e,t,n.mergeThreshold),Ao(p);const A=ce()-g,m=rh(o),_=2+Math.trunc(Math.log(l.dimension)),w=l.values.byteLength+e*(1+_)*Float64Array.BYTES_PER_ELEMENT+l.dimension*l.dimension*2*Float64Array.BYTES_PER_ELEMENT+e*2*Int32Array.BYTES_PER_ELEMENT+l.dimension*3*Float64Array.BYTES_PER_ELEMENT+_*Int32Array.BYTES_PER_ELEMENT;return n.onStats?.({count:e,dimension:t,retainedPerRow:o.retainedPerRow,undirectedEdgeCount:o.undirectedEdgeCount,speakerCountBeforePostprocess:l.dimension,basisSize:l.basisSize,affinityMs:u,eigensolverMs:f,kmeansMs:h,postprocessMs:A,totalMs:ce()-s,maximumEigenResidual:l.maximumResidual,eigenvalues:Array.from(l.eigenvalues),avoidedDenseMatrixBytes:2*e*e*Float32Array.BYTES_PER_ELEMENT,peakWorkingBytes:Math.max(o.buildPeakBytes,m+l.eigensolverPeakBytes,l.values.byteLength+w)}),p}function Gf(a,e,t,r=Eo,n=Po){if(ko(a,e,t),!(r>=0&&r<=1))throw new RangeError("pValue must be in [0, 1]");if(e===0)return{rowOffsets:new Int32Array(1),columns:new Int32Array,weights:new Float32Array,degrees:new Float32Array,retainedPerRow:0,undirectedEdgeCount:0,buildPeakBytes:0};et("minPrunedNeighbors",n,1,e);const s=Math.min(Math.trunc((1-r)*e),e-n),i=e-s,o=eh(a,e,t),u=new Int32Array(e*i);u.fill(-1);const c=new Float32Array(e*i);c.fill(Number.NEGATIVE_INFINITY);for(let _=0;_<e;_+=1){const w=_*t;for(let b=_;b<e;b+=1){const y=b*t;let E=0;for(let P=0;P<t;P+=1)E+=o[w+P]*o[y+P];const v=Math.fround(E);Xs(u,c,_*i,i,b,v),b!==_&&Xs(u,c,b*i,i,_,v)}}const l=new Int32Array(e);let f=0;for(let _=0;_<e;_+=1){const w=_*i;for(let b=0;b<i;b+=1){const y=u[w+b],E=c[w+b];y<0||y===_||E===0||y<_&&Zs(u,y*i,i,_)>=0||(l[_]=l[_]+1,l[y]=l[y]+1,f+=1)}}const d=new Int32Array(e+1);for(let _=0;_<e;_+=1)d[_+1]=d[_]+l[_];const p=new Int32Array(f*2),h=new Float32Array(f*2),g=new Float32Array(e),A=d.slice(0,e);for(let _=0;_<e;_+=1){const w=_*i;for(let b=0;b<i;b+=1){const y=u[w+b],E=c[w+b];if(y<0||y===_||E===0)continue;const v=Zs(u,y*i,i,_);if(y<_&&v>=0)continue;const P=Math.fround(.5*(E+(v>=0?c[v]:0))),k=A[_],S=A[y];p[k]=y,h[k]=P,p[S]=_,h[S]=P,A[_]=k+1,A[y]=S+1,g[_]=Math.fround(g[_]+Math.abs(P)),g[y]=Math.fround(g[y]+Math.abs(P))}}const m=d.byteLength+p.byteLength+h.byteLength+g.byteLength;return{rowOffsets:d,columns:p,weights:h,degrees:g,retainedPerRow:i,undirectedEdgeCount:f,buildPeakBytes:o.byteLength+u.byteLength+c.byteLength+l.byteLength+A.byteLength+m}}function Wf(a,e,t,r,n,s){const i=Math.min(r,e-1),o=Math.min(e,(n??i)+1),u=qf(a,e,o,s);let c=n;if(c===null){let f=Number.NEGATIVE_INFINITY;c=t;for(let d=t;d<=i;d+=1){const p=u.eigenvalues[d]-u.eigenvalues[d-1];p>f&&(f=p,c=d)}}const l=new Float64Array(e*c);for(let f=0;f<e;f+=1)for(let d=0;d<c;d+=1)l[f*c+d]=u.eigenvectors[f*o+d];return{values:l,dimension:c,eigenvalues:u.eigenvalues,maximumResidual:u.maximumResidual,basisSize:u.basisSize,graph:a,eigensolverPeakBytes:u.peakWorkingBytes+l.byteLength}}function qf(a,e,t,r){const n=Math.min(e,Math.max(t+1,r)),s=Math.min(t,n),i=new Float64Array(e*n),o=new Float64Array(e),u=new Float64Array(e);let c=2654435769,l=0;for(let w=0;w<s;w+=1){if(w===0)o.fill(1);else for(let b=0;b<e;b+=1)c=ei(c),o[b]=c/4294967296-.5;if(!br(i,e,l,o))throw new Error("Unable to initialize spectral Krylov basis");l+=1}let f=0;for(;l<n;){const w=l;let b=0;for(let y=f;y<w&&l<n;y+=1){if(Vs(a,i,e,y,o),!br(i,e,l,o)){for(let E=0;E<e;E+=1)c=ei(c),o[E]=c/4294967296-.5;if(!br(i,e,l,o))continue}l+=1,b+=1}if(b===0)break;f=w}const d=l,p=new Float64Array(d*d);for(let w=0;w<d;w+=1){Vs(a,i,e,w,u);for(let b=0;b<=w;b+=1){let y=0;const E=b*e;for(let v=0;v<e;v+=1)y+=i[E+v]*u[v];p[b*d+w]=y,p[w*d+b]=y}}const h=Hf(p,d),g=Array.from({length:d},(w,b)=>b).sort((w,b)=>{const y=h.values[w]-h.values[b];return y===0?w-b:y}),A=new Float64Array(t),m=new Float64Array(e*t);for(let w=0;w<t;w+=1){const b=g[w];A[w]=h.values[b];for(let y=0;y<d;y+=1){const E=h.vectors[y*d+b];if(E===0)continue;const v=y*e;for(let P=0;P<e;P+=1){const k=P*t+w;m[k]=m[k]+i[v+P]*E}}}let _=0;for(let w=0;w<t;w+=1){Qf(a,m,e,t,w,u);let b=0;for(let y=0;y<e;y+=1){const E=u[y]-A[w]*m[y*t+w];b+=E*E}_=Math.max(_,Math.sqrt(b))}return{eigenvalues:A,eigenvectors:m,maximumResidual:_,basisSize:d,peakWorkingBytes:i.byteLength+o.byteLength+u.byteLength+p.byteLength+h.values.byteLength+h.vectors.byteLength+A.byteLength+m.byteLength}}function br(a,e,t,r){for(let o=0;o<2;o+=1)for(let u=0;u<t;u+=1){const c=u*e;let l=0;for(let f=0;f<e;f+=1)l+=a[c+f]*r[f];for(let f=0;f<e;f+=1)r[f]=r[f]-l*a[c+f]}let n=0;for(let o=0;o<e;o+=1)n+=r[o]*r[o];if(!(n>1e-24))return!1;const s=1/Math.sqrt(n),i=t*e;for(let o=0;o<e;o+=1)a[i+o]=r[o]*s;return!0}function Vs(a,e,t,r,n){const s=r*t;for(let i=0;i<t;i+=1){let o=a.degrees[i]*e[s+i];for(let u=a.rowOffsets[i];u<a.rowOffsets[i+1];u+=1)o-=a.weights[u]*e[s+a.columns[u]];n[i]=o}}function Qf(a,e,t,r,n,s){for(let i=0;i<t;i+=1){let o=a.degrees[i]*e[i*r+n];for(let u=a.rowOffsets[i];u<a.rowOffsets[i+1];u+=1)o-=a.weights[u]*e[a.columns[u]*r+n];s[i]=o}}function Hf(a,e){const t=a.slice(),r=new Float64Array(e*e);for(let i=0;i<e;i+=1)r[i*e+i]=1;const n=30;for(let i=0;i<n;i+=1){let o=0,u=0;for(let c=0;c<e;c+=1)u=Math.max(u,Math.abs(t[c*e+c]));for(let c=0;c<e-1;c+=1)for(let l=c+1;l<e;l+=1){const f=c*e+l,d=t[f];if(o=Math.max(o,Math.abs(d)),Math.abs(d)<=Number.EPSILON*8*(Math.abs(t[c*e+c])+Math.abs(t[l*e+l])+1))continue;const p=t[c*e+c],h=t[l*e+l],g=(h-p)/(2*d),A=(g>=0?1:-1)/(Math.abs(g)+Math.sqrt(1+g*g)),m=1/Math.sqrt(1+A*A),_=A*m;t[c*e+c]=p-A*d,t[l*e+l]=h+A*d,t[f]=0,t[l*e+c]=0;for(let w=0;w<e;w+=1){if(w===c||w===l)continue;const b=t[w*e+c],y=t[w*e+l],E=m*b-_*y,v=_*b+m*y;t[w*e+c]=E,t[c*e+w]=E,t[w*e+l]=v,t[l*e+w]=v}for(let w=0;w<e;w+=1){const b=r[w*e+c],y=r[w*e+l];r[w*e+c]=m*b-_*y,r[w*e+l]=_*b+m*y}}if(o<=Math.max(1,u)*1e-12)break}const s=new Float64Array(e);for(let i=0;i<e;i+=1)s[i]=t[i*e+i];return{values:s,vectors:r}}function jf(a,e,t){if(t===1)return new Int32Array(e);const r=a.slice(),n=new Float64Array(t);for(let h=0;h<e;h+=1)for(let g=0;g<t;g+=1)n[g]=n[g]+r[h*t+g];for(let h=0;h<t;h+=1)n[h]=n[h]/e;for(let h=0;h<e;h+=1)for(let g=0;g<t;g+=1){const A=h*t+g;r[A]=r[A]-n[g]}let s=0;for(let h=0;h<t;h+=1){let g=0;for(let A=0;A<e;A+=1){const m=r[A*t+h];g+=m*m}s+=g/e}const i=s/t*1e-4;let o=Yf(r,e,t),u=new Float64Array(t*t);const c=new Int32Array(e);c.fill(-1);const l=new Int32Array(e);l.fill(-1);const f=new Float64Array(t),d=new Float64Array(t);let p=!1;for(let h=0;h<300;h+=1){u.fill(0),f.fill(0),Ks(r,o,c,e,t);for(let m=0;m<e;m+=1){const _=c[m];f[_]=f[_]+1;for(let w=0;w<t;w+=1){const b=_*t+w;u[b]=u[b]+r[m*t+w]}}Vf(r,o,u,c,f,e,t),Kf(u,f,t);let g=0;for(let m=0;m<t;m+=1){let _=0;for(let w=0;w<t;w+=1){const b=o[m*t+w]-u[m*t+w];_+=b*b}d[m]=Math.sqrt(_),g+=d[m]*d[m]}const A=o;if(o=u,u=A,th(c,l)){p=!0;break}if(g<=i)break;l.set(c)}return p||Ks(r,o,c,e,t),c}function Yf(a,e,t){const r=new Xf(0),n=new Float64Array(t*t),s=new Float64Array(e),i=Math.min(e-1,Math.floor(r.double()*e));Qr(a,i,n,0,t);let o=0;for(let f=0;f<e;f+=1){const d=ot(a,f,n,0,t);s[f]=d,o+=d}const u=2+Math.trunc(Math.log(t)),c=new Int32Array(u),l=new Float64Array(e*u);for(let f=1;f<t;f+=1){for(let h=0;h<u;h+=1){const g=r.double()*o;let A=0,m=e-1;for(let _=0;_<e;_+=1)if(A+=s[_],A>=g){m=_;break}c[h]=m}let d=0,p=Number.POSITIVE_INFINITY;for(let h=0;h<u;h+=1){const g=c[h];let A=0;for(let m=0;m<e;m+=1){const _=ot(a,m,a,g,t),w=Math.min(s[m],_);l[h*e+m]=w,A+=w}A<p&&(p=A,d=h)}s.set(l.subarray(d*e,(d+1)*e)),o=p,Qr(a,c[d],n,f,t)}return n}function Ks(a,e,t,r,n){for(let s=0;s<r;s+=1){let i=0,o=ot(a,s,e,0,n);for(let u=1;u<n;u+=1){const c=ot(a,s,e,u,n);c<o&&(o=c,i=u)}t[s]=i}}function Vf(a,e,t,r,n,s,i){const o=[];for(let c=0;c<i;c+=1)n[c]===0&&o.push(c);if(o.length===0)return;const u=Array.from({length:s},(c,l)=>l);if(u.sort((c,l)=>{const f=ot(a,c,e,r[c],i);return ot(a,l,e,r[l],i)-f||l-c}),ot(a,u[0],e,r[u[0]],i)!==0)for(let c=0;c<o.length;c+=1){const l=u[c],f=r[l],d=o[c];for(let p=0;p<i;p+=1){const h=a[l*i+p],g=f*i+p;t[g]=t[g]-h,t[d*i+p]=h}n[d]=1,n[f]=n[f]-1}}function Kf(a,e,t){let r=0;for(let n=1;n<t;n+=1)e[n]>e[r]&&(r=n);for(let n=0;n<t;n+=1)if(e[n]>0){const s=1/e[n];for(let i=0;i<t;i+=1){const o=n*t+i;a[o]=a[o]*s}}else Qr(a,r,a,n,t)}class Xf{state=new Uint32Array(624);index=624;constructor(e){this.state[0]=e>>>0;for(let t=1;t<624;t+=1){const r=this.state[t-1];this.state[t]=Math.imul(1812433253,r^r>>>30)+t>>>0}}double(){const e=this.uint32()>>>5,t=this.uint32()>>>6;return(e*67108864+t)/9007199254740992}uint32(){this.index>=624&&this.twist();let e=this.state[this.index++];return e^=e>>>11,e^=e<<7&2636928640,e^=e<<15&4022730752,e^=e>>>18,e>>>0}twist(){for(let e=0;e<624;e+=1){const t=this.state[e]&2147483648|this.state[(e+1)%624]&2147483647;this.state[e]=this.state[(e+397)%624]^t>>>1^(t&1?2567483615:0)}this.index=0}}function Xs(a,e,t,r,n,s){if(!Jf(s,n,e[t],a[t]))return;a[t]=n,e[t]=s;let i=0;for(;;){const o=i*2+1;if(o>=r)return;const u=o+1;let c=o;if(u<r&&Js(e[t+u],a[t+u],e[t+o],a[t+o])&&(c=u),!Js(e[t+c],a[t+c],e[t+i],a[t+i]))return;Zf(a,e,t+i,t+c),i=c}}function Jf(a,e,t,r){return a>t||a===t&&e<r}function Js(a,e,t,r){return a<t||a===t&&e>r}function Zf(a,e,t,r){const n=a[t];a[t]=a[r],a[r]=n;const s=e[t];e[t]=e[r],e[r]=s}function Zs(a,e,t,r){for(let n=0;n<t;n+=1)if(a[e+n]===r)return e+n;return-1}function eh(a,e,t){const r=new Float32Array(a.length);for(let n=0;n<e;n+=1){const s=n*t;let i=0;for(let u=0;u<t;u+=1){const c=a[s+u];i+=c*c}const o=i>0?1/Math.sqrt(i):1;for(let u=0;u<t;u+=1)r[s+u]=Math.fround(a[s+u]*o)}return r}function ot(a,e,t,r,n){let s=0;for(let i=0;i<n;i+=1){const o=a[e*n+i]-t[r*n+i];s+=o*o}return s}function Qr(a,e,t,r,n){t.set(a.subarray(e*n,(e+1)*n),r*n)}function th(a,e){for(let t=0;t<a.length;t+=1)if(a[t]!==e[t])return!1;return!0}function ah(a){const e={pValue:a.pValue??Eo,minPrunedNeighbors:a.minPrunedNeighbors??Po,minSpeakers:a.minSpeakers??Rf,maxSpeakers:a.maxSpeakers??If,oracleSpeakerCount:a.oracleSpeakerCount===void 0?null:a.oracleSpeakerCount,clusterLine:a.clusterLine??Uf,minClusterSize:a.minClusterSize??Nf,mergeThreshold:a.mergeThreshold===void 0?Ff:a.mergeThreshold,onStats:a.onStats??null};if(!(e.pValue>=0&&e.pValue<=1))throw new RangeError("pValue must be in [0, 1]");if(et("minPrunedNeighbors",e.minPrunedNeighbors,1,4096),et("minSpeakers",e.minSpeakers,1,64),et("maxSpeakers",e.maxSpeakers,1,64),e.maxSpeakers<e.minSpeakers)throw new RangeError("maxSpeakers must be at least minSpeakers");if(e.oracleSpeakerCount!==null&&et("oracleSpeakerCount",e.oracleSpeakerCount,e.minSpeakers,e.maxSpeakers),et("clusterLine",e.clusterLine,1,1e6),et("minClusterSize",e.minClusterSize,1,1e6),e.mergeThreshold!==null&&(!Number.isFinite(e.mergeThreshold)||e.mergeThreshold<=0||e.mergeThreshold>1))throw new RangeError("mergeThreshold must be null or in (0, 1]");return e}function ko(a,e,t){if(!Number.isInteger(e)||e<0)throw new RangeError("count must be a non-negative integer");if(!Number.isInteger(t)||t<=0)throw new RangeError("dim must be a positive integer");if(a.length!==e*t)throw new RangeError(`embeddings length ${a.length} does not match count * dim (${e*t})`);for(let r=0;r<a.length;r+=1)if(!Number.isFinite(a[r]))throw new RangeError(`embeddings contains a non-finite value at index ${r}`)}function et(a,e,t,r){if(!Number.isInteger(e)||e<t||e>r)throw new RangeError(`${a} must be an integer in [${t}, ${r}]`)}function rh(a){return a.rowOffsets.byteLength+a.columns.byteLength+a.weights.byteLength+a.degrees.byteLength}function ei(a){let e=a|0;return e^=e<<13,e^=e>>>17,e^=e<<5,e>>>0}function ce(){return typeof performance>"u"?Date.now():performance.now()}const ti=32768;class nh{constructor(e,t=r=>new Worker(r,{type:"module",name:"senko-exact-knn"})){this.options=e,this.createWorker=t}options;createWorker;worker;active=!1;broken=!1;dimension=0;neighborCount=0;rows=0;peakRows=0;nextRequestId=1;pending=new Map;get heapBytes(){if(this.peakRows===0)return 0;let e=1024;for(;e<this.peakRows;)e*=2;return e*(this.dimension*Float32Array.BYTES_PER_ELEMENT+this.neighborCount*(Int32Array.BYTES_PER_ELEMENT+Float32Array.BYTES_PER_ELEMENT))}warmup(){if(this.broken)return!1;try{return this.worker??=this.startWorker(),this.worker.postMessage({type:"warmup",wasmUrl:this.options.wasmUrl}),!0}catch{return this.fail(),!1}}begin(e,t,r=0){if(this.active=!1,!this.broken)try{this.worker??=this.startWorker(),this.worker.postMessage({type:"begin",wasmUrl:this.options.wasmUrl,dimension:e,neighborCount:t,initialRows:Math.min(ti,Math.max(0,Math.ceil(r)))}),this.dimension=e,this.neighborCount=t,this.rows=0,this.active=!0}catch{this.fail()}}append(e,t,r){if(!this.active||this.worker===void 0)return;if(t!==this.rows||e.length<r*this.dimension||this.rows+r>ti){this.cancel();return}const n=e.slice(0,r*this.dimension);try{this.worker.postMessage({type:"append",values:n,rowCount:r},[n.buffer]),this.rows+=r,this.peakRows=Math.max(this.peakRows,this.rows)}catch{this.fail()}}async finish(e){if(!this.active||this.worker===void 0)return;if(this.active=!1,e!==this.rows||e<this.neighborCount){this.worker.postMessage({type:"cancel"});return}const t=this.nextRequestId++,r=this.neighborCount,n=await new Promise(s=>{this.pending.set(t,s);try{this.worker.postMessage({type:"finish",requestId:t,rowCount:e})}catch{this.fail()}});if(!(n===void 0||!n.ok||n.indices.length!==e*r||n.distances.length!==e*r))return{indices:n.indices,distances:n.distances,neighborCount:r}}cancel(){if(this.active){this.active=!1;try{this.worker?.postMessage({type:"cancel"})}catch{this.fail()}}}dispose(){this.fail()}startWorker(){const e=this.createWorker(this.options.workerUrl);return e.addEventListener("message",t=>{const r=t.data;if(r?.type!=="result")return;const n=this.pending.get(r.requestId);this.pending.delete(r.requestId),n?.(r)}),e.addEventListener("error",()=>this.fail()),e}fail(){this.broken=!0,this.active=!1;try{this.worker?.terminate()}catch{}this.worker=void 0;for(const e of this.pending.values())e(void 0);this.pending.clear()}}const Aa=new Map,ai={env:{emscripten_notify_memory_growth(a){}}};class Ht{exports;warmed=!1;peakArenaUsedBytes=0;peakReturnedJsBytes=0;lastHeapBytes=0;lastArenaCapacityBytes=0;constructor(e){e._initialize(),this.exports=e,this.reserveArena(e,mh);const t=e.memory.buffer.byteLength,r=e.cluster_heap_base(),n=e.cluster_heap_capacity();if(r<=0||n<=0||r+n>t)throw new Error("Clustering WASM scratch arena is outside linear memory");this.lastArenaCapacityBytes=n}static async create(e){const t=await WebAssembly.instantiate(await sh(e),ai);return Ht.fromInstance(t)}static async fromBytes(e){const t=await WebAssembly.instantiate(e,ai),r=t instanceof WebAssembly.Instance?t:t.instance;return Ht.fromInstance(r)}get memoryStats(){const e=this.exports?.cluster_heap_capacity()??this.lastArenaCapacityBytes,t=this.exports?.memory.buffer.byteLength??this.lastHeapBytes;return this.lastHeapBytes=t,this.lastArenaCapacityBytes=e,{heapBytes:t,arenaCapacityBytes:e,peakArenaUsedBytes:this.peakArenaUsedBytes,peakReturnedJsBytes:this.peakReturnedJsBytes}}warmup(){this.requireExports(),!this.warmed&&(this.warmProductionKernels(),this.warmed=!0)}warmProductionKernels(){this.buildNativeUmapCosineKnn(ri(4096,8,1542469173),4096,8,40,1831565813);const r=ih();this.buildNativeUmapFuzzyGraph(r,$a);const n=oh();this.initializeNativeUmapSpectral(n,tt,60);const s=1024,i=8;this.clusterHdbscanF64Semantics(ri(s,i,2752067618),s,i,20,10)}buildNativeUmapCosineKnn(e,t,r,n,s){if(si("native UMAP input",e,t,r),!Number.isSafeInteger(n)||n<=0||n>t)throw new RangeError("native UMAP neighbor count must be in [1, count]");if(!Number.isSafeInteger(s)||s<0||s>Ve)throw new RangeError("native UMAP random seed must be an unsigned 32-bit integer");const o=this.requireExports().cluster_umap_cosine_knn_workspace_bytes(t,r,n,s);if(o===0)throw new RangeError("native UMAP neighbor dimensions or parameters are unsupported");const u=V("native UMAP k-NN output",t,n),c=this.beginOperation(hh(t,r,n,o)),l=this.copyFloat32(c,e),f=this.allocate(c,u*Int32Array.BYTES_PER_ELEMENT,Int32Array.BYTES_PER_ELEMENT),d=this.allocate(c,u*Float32Array.BYTES_PER_ELEMENT,Float32Array.BYTES_PER_ELEMENT);return this.requireSuccess("native UMAP cosine k-NN",c.cluster_umap_cosine_knn(l,t,r,n,s,f,d),c),this.observeReturnedJsBytes(u*(Int32Array.BYTES_PER_ELEMENT+Float32Array.BYTES_PER_ELEMENT)),{indices:this.copyInt32Result(c,f,u),distances:this.copyFloat32Result(c,d,u),neighborCount:n}}buildNativeUmapFuzzyGraph(e,t){const r=e.neighborCount,n=V("native UMAP fuzzy k-NN input",t,r);if(e.indices.length!==n||e.distances.length!==n)throw new RangeError("native UMAP fuzzy k-NN arrays have invalid lengths");const s=this.requireExports(),i=s.cluster_umap_fuzzy_workspace_bytes(t,r),o=s.cluster_umap_fuzzy_max_entries(t,r);if(i===0||o===0)throw new RangeError("native UMAP fuzzy graph dimensions are unsupported");const u=this.beginOperation(dh(t,r,i,o)),c=this.copyInt32(u,e.indices),l=this.copyFloat32(u,e.distances),f=this.allocate(u,t*Float32Array.BYTES_PER_ELEMENT,Float32Array.BYTES_PER_ELEMENT),d=this.allocate(u,t*Float32Array.BYTES_PER_ELEMENT,Float32Array.BYTES_PER_ELEMENT),p=this.allocate(u,(t+1)*Int32Array.BYTES_PER_ELEMENT,Int32Array.BYTES_PER_ELEMENT),h=this.allocate(u,o*Int32Array.BYTES_PER_ELEMENT,Int32Array.BYTES_PER_ELEMENT),g=this.allocate(u,o*Float32Array.BYTES_PER_ELEMENT,Float32Array.BYTES_PER_ELEMENT),A=this.allocate(u,Uint32Array.BYTES_PER_ELEMENT,Uint32Array.BYTES_PER_ELEMENT);this.requireSuccess("native UMAP fuzzy graph",u.cluster_umap_fuzzy_graph(c,l,t,r,f,d,p,h,g,A),u);const _=new Uint32Array(u.memory.buffer)[A/Uint32Array.BYTES_PER_ELEMENT];if(_>o)throw new Error("native UMAP fuzzy graph returned an invalid edge count");return this.observeReturnedJsBytes((t*2+_)*Float32Array.BYTES_PER_ELEMENT+(t+1+_)*Int32Array.BYTES_PER_ELEMENT),{rowOffsets:this.copyInt32Result(u,p,t+1),columnIndices:this.copyInt32Result(u,h,_),values:this.copyFloat32Result(u,g,_),sigmas:this.copyFloat32Result(u,f,t),rhos:this.copyFloat32Result(u,d,t)}}initializeNativeUmapSpectral(e,t,r){if(!Number.isSafeInteger(t)||t<3||!Number.isSafeInteger(r)||r<1||r>t-2||e.rowOffsets.length!==t+1||e.columnIndices.length!==e.values.length)throw new RangeError("native UMAP spectral graph shape is invalid");const n=e.values.length;if(e.rowOffsets[0]!==0||e.rowOffsets[t]!==n)throw new RangeError("native UMAP spectral CSR offsets are invalid");const s=V("native UMAP spectral output",t,r),o=this.requireExports().cluster_umap_spectral_workspace_bytes(t,n,r);if(o===0)throw new RangeError("native UMAP spectral dimensions are unsupported");const u=this.beginOperation(ph(t,r,n,o)),c=this.copyInt32(u,e.rowOffsets),l=this.copyInt32(u,e.columnIndices),f=this.copyFloat32(u,e.values),d=this.allocate(u,s*Float64Array.BYTES_PER_ELEMENT,Float64Array.BYTES_PER_ELEMENT),p=this.allocate(u,r*Float64Array.BYTES_PER_ELEMENT,Float64Array.BYTES_PER_ELEMENT),h=this.allocate(u,4*Int32Array.BYTES_PER_ELEMENT,Int32Array.BYTES_PER_ELEMENT),g=this.allocate(u,3*Float64Array.BYTES_PER_ELEMENT,Float64Array.BYTES_PER_ELEMENT),A=this.allocate(u,Uint32Array.BYTES_PER_ELEMENT,Uint32Array.BYTES_PER_ELEMENT);this.requireSuccess("native UMAP spectral initialization",u.cluster_umap_spectral(c,l,f,t,n,r,d,p,h,g,A),u);const m=yr(u.memory,h,4),_=vr(u.memory,g,3),w=new Uint32Array(u.memory.buffer,A,1)[0];return this.observeReturnedJsBytes((s+r)*Float64Array.BYTES_PER_ELEMENT),{values:this.copyFloat64Result(u,d,s),eigenvalues:this.copyFloat64Result(u,p,r),stats:{requestedEigenpairs:m[0],basisSize:m[1],restartCount:m[2],convergedEigenpairs:m[3],maximumResidual:_[0],smallestEigenvalue:_[1],largestReturnedEigenvalue:_[2],peakWorkingBytes:w}}}initializeNativeUmapLayout(e,t,r,n,s){const i=V("native UMAP layout initialization",t,r);if(e.length!==i)throw new RangeError("native UMAP spectral embedding has an invalid length");if(!Number.isSafeInteger(n)||n<0||n>Ve)throw new RangeError("native UMAP random seed must be an unsigned 32-bit integer");const u=this.requireExports().cluster_umap_initialization_workspace_bytes(r);if(u===0)throw new RangeError("native UMAP initialization dimensions are unsupported");const c=this.beginOperation(gh(t,r,u)),l=this.copyFloat64(c,e),f=this.allocate(c,i*Float32Array.BYTES_PER_ELEMENT,Float32Array.BYTES_PER_ELEMENT),d=this.allocate(c,3*BigInt64Array.BYTES_PER_ELEMENT,BigInt64Array.BYTES_PER_ELEMENT);return this.requireSuccess("native UMAP layout initialization",c.cluster_umap_initialize_layout(l,t,r,n,s?1:0,f,d),c),this.observeReturnedJsBytes(i*Float32Array.BYTES_PER_ELEMENT+3*BigInt64Array.BYTES_PER_ELEMENT),{embedding:this.copyFloat32Result(c,f,i),rngState:this.copyBigInt64Result(c,d,3)}}clusterHdbscanF64Semantics(e,t,r,n,s){si("HDBSCAN projection",e,t,r);const o=this.requireExports().cluster_hdbscan_workspace_bytes(t,r,n,s);if(o===0)throw new RangeError("HDBSCAN dimensions or parameters are unsupported");const u=fh(t,r,o),c=this.beginOperation(u),l=this.copyFloat32(c,e),f=this.allocate(c,t*Int32Array.BYTES_PER_ELEMENT,Int32Array.BYTES_PER_ELEMENT);return this.requireSuccess("HDBSCAN Float64 semantics",c.cluster_hdbscan_f64_semantics(l,t,r,n,s,f),c),this.observeReturnedJsBytes(t*Int32Array.BYTES_PER_ELEMENT),this.copyInt32Result(c,f,t)}dispose(){this.exports!==void 0&&(this.lastHeapBytes=this.exports.memory.buffer.byteLength,this.lastArenaCapacityBytes=this.exports.cluster_heap_capacity()),this.exports=void 0}static fromInstance(e){return new Ht(e.exports)}beginOperation(e){const t=this.requireExports();return this.reserveArena(t,e),t.cluster_reset(),t}reserveArena(e,t){if(!Number.isSafeInteger(t)||t<0||t>Ve)throw new RangeError(`Clustering WASM scratch requirement ${t} is outside the wasm32 address range`);if(t>e.cluster_heap_capacity()&&e.cluster_reserve(t)!==1)throw new RangeError(`Clustering WASM could not reserve ${t} scratch bytes`);const r=e.cluster_heap_base(),n=e.cluster_heap_capacity();if(r<=0||n<t||r+n>e.memory.buffer.byteLength)throw new Error("Clustering WASM scratch arena is outside linear memory");this.lastHeapBytes=e.memory.buffer.byteLength,this.lastArenaCapacityBytes=n}requireExports(){if(this.exports===void 0)throw new Error("WasmClusteringKernels has been disposed");return this.exports}allocate(e,t,r){const n=e.cluster_alloc(t,r);if(n===0)throw new RangeError(`Clustering WASM scratch arena exhausted while allocating ${t} bytes`);return n}copyFloat32(e,t){const r=this.allocate(e,t.byteLength,Float32Array.BYTES_PER_ELEMENT);return ni(e.memory,r,t.length).set(t),r}copyInt32(e,t){const r=this.allocate(e,t.byteLength,Int32Array.BYTES_PER_ELEMENT);return yr(e.memory,r,t.length).set(t),r}copyFloat64(e,t){const r=this.allocate(e,t.byteLength,Float64Array.BYTES_PER_ELEMENT);return vr(e.memory,r,t.length).set(t),r}copyFloat32Result(e,t,r){return ni(e.memory,t,r).slice()}copyInt32Result(e,t,r){return yr(e.memory,t,r).slice()}copyFloat64Result(e,t,r){return vr(e.memory,t,r).slice()}copyBigInt64Result(e,t,r){return uh(e.memory,t,r).slice()}requireSuccess(e,t,r){if(this.peakArenaUsedBytes=Math.max(this.peakArenaUsedBytes,r.cluster_heap_used()),t!==1)throw new Error(`Clustering WASM ${e} failed (${t})`)}observeReturnedJsBytes(e){this.peakReturnedJsBytes=Math.max(this.peakReturnedJsBytes,e)}}function sh(a){const e=Aa.get(a);if(e!==void 0)return e;const t=fetch(a).then(async r=>{if(!r.ok)throw new Error(`HTTP ${r.status} fetching clustering Wasm`);try{return await WebAssembly.compileStreaming(r.clone())}catch{return WebAssembly.compile(await r.arrayBuffer())}});return Aa.set(a,t),t.catch(()=>{Aa.get(a)===t&&Aa.delete(a)}),t}const $a=96,Lt=40,tt=96,wa=16;function ri(a,e,t){const r=new Float32Array(a*e);let n=t;for(let s=0;s<r.length;s+=1)n=Math.imul(n,1664525)+1013904223>>>0,r[s]=(n>>>8)/16777216*2-1;return r}function ih(){const a=new Int32Array($a*Lt),e=new Float32Array(a.length);for(let t=0;t<$a;t+=1){const r=t*Lt;for(let n=0;n<Lt;n+=1)a[r+n]=(t+n)%$a,e[r+n]=n/Lt}return{indices:a,distances:e,neighborCount:Lt}}function oh(){const a=tt*wa,e=new Int32Array(tt+1),t=new Int32Array(a),r=new Float32Array(a);for(let n=0;n<tt;n+=1){e[n]=n*wa;for(let s=0;s<wa;s+=1){const i=(s>>>1)+1,o=(n+(s&1?i:tt-i))%tt,u=n*wa+s,c=Math.min(n,o),l=Math.max(n,o),f=(Math.imul(c+1,2654435761)^Math.imul(l+3,2246822519))>>>0;t[u]=o,r[u]=.15+f%850/1e3}}return e[tt]=a,{rowOffsets:e,columnIndices:t,values:r}}function ni(a,e,t){return qa(a,e,t,Float32Array.BYTES_PER_ELEMENT),new Float32Array(a.buffer,e,t)}function yr(a,e,t){return qa(a,e,t,Int32Array.BYTES_PER_ELEMENT),new Int32Array(a.buffer,e,t)}function vr(a,e,t){return qa(a,e,t,Float64Array.BYTES_PER_ELEMENT),new Float64Array(a.buffer,e,t)}function uh(a,e,t){return qa(a,e,t,BigInt64Array.BYTES_PER_ELEMENT),new BigInt64Array(a.buffer,e,t)}function qa(a,e,t,r){const n=e+t*r;if(e<0||t<0||e%r!==0||n>a.buffer.byteLength)throw new Error("Clustering WASM typed-array view is outside linear memory")}function si(a,e,t,r){ch(a,e,V(a,t,r))}function ch(a,e,t){if(e.length!==t)throw new RangeError(`${a} length ${e.length} does not match expected ${t}`)}function V(a,...e){let t=1n;for(const r of e){if(!Number.isSafeInteger(r)||r<0||r>ii)throw new RangeError(`${a} dimension ${r} is outside the signed wasm32 range`);if(t*=BigInt(r),t>BigInt(ii))throw new RangeError(`${a} element count exceeds the signed wasm32 index range`)}return Number(t)}class ra{cursor;constructor(e=0n){this.cursor=e}add(e,t,r=16n){const n=e*t;if(n<0n||n>oi)throw new RangeError(`Clustering WASM allocation of ${n} bytes is outside the wasm32 address range`);if(this.cursor=lh(this.cursor,r)+n,this.cursor>oi)throw new RangeError(`Clustering WASM scratch requirement ${this.cursor} is outside the wasm32 address range`)}bytes(){return Number(this.cursor)}}function lh(a,e){return a+e-1n&~(e-1n)}function fh(a,e,t){if(V("HDBSCAN projection",a,e),V("HDBSCAN labels",a),!Number.isSafeInteger(t)||t<=0||t>Ve)throw new RangeError(`HDBSCAN workspace ${t} is outside the wasm32 address range`);const r=new ra;return r.add(BigInt(a)*BigInt(e),4n,4n),r.add(BigInt(a),4n,4n),r.add(BigInt(t),1n,16n),r.bytes()}function hh(a,e,t,r){V("native UMAP input",a,e);const n=V("native UMAP k-NN output",a,t);if(!Number.isSafeInteger(r)||r<=0||r>Ve)throw new RangeError(`native UMAP workspace ${r} is outside the wasm32 address range`);const s=new ra;return s.add(BigInt(a)*BigInt(e),4n,4n),s.add(BigInt(n),4n,4n),s.add(BigInt(n),4n,4n),s.add(BigInt(r),1n,16n),s.bytes()}function dh(a,e,t,r){const n=V("native UMAP fuzzy k-NN input",a,e);if(V("native UMAP fuzzy maximum entries",r),!Number.isSafeInteger(t)||t<=0||t>Ve)throw new RangeError(`native UMAP fuzzy workspace ${t} is outside the wasm32 address range`);const s=new ra;return s.add(BigInt(n),4n,4n),s.add(BigInt(n),4n,4n),s.add(BigInt(a),4n,4n),s.add(BigInt(a),4n,4n),s.add(BigInt(a+1),4n,4n),s.add(BigInt(r),4n,4n),s.add(BigInt(r),4n,4n),s.add(1n,4n,4n),s.add(BigInt(t),1n,16n),s.bytes()}function ph(a,e,t,r){const n=V("native UMAP spectral output",a,e);if(V("native UMAP spectral edges",t),!Number.isSafeInteger(r)||r<=0||r>Ve)throw new RangeError(`native UMAP spectral workspace ${r} is outside the wasm32 address range`);const s=new ra;return s.add(BigInt(a+1),4n,4n),s.add(BigInt(t),4n,4n),s.add(BigInt(t),4n,4n),s.add(BigInt(n),8n,8n),s.add(BigInt(e),8n,8n),s.add(4n,4n,4n),s.add(3n,8n,8n),s.add(1n,4n,4n),s.add(BigInt(r),1n,16n),s.bytes()}function gh(a,e,t){const r=V("native UMAP layout initialization",a,e);if(!Number.isSafeInteger(t)||t<=0||t>Ve)throw new RangeError(`native UMAP initialization workspace ${t} is outside the wasm32 address range`);const n=new ra;return n.add(BigInt(r),8n,8n),n.add(BigInt(r),4n,4n),n.add(3n,8n,8n),n.add(BigInt(t),1n,16n),n.bytes()}const ii=2147483647,Ve=4294967295,oi=0xffffffffn,mh=10*1024*1024;function _h(a,e){const t=new Int32Array(e).fill(-1),r=[],n=new Int32Array(e);for(let s=0;s<e;s+=1){if(t[s]!==-1)continue;const i=r.length;let o=0,u=0;for(n[u++]=s,t[s]=i;u>0;){const c=n[--u];o+=1;const l=a.rowOffsets[c+1];for(let f=a.rowOffsets[c];f<l;f+=1){const d=a.columnIndices[f];t[d]===-1&&(t[d]=i,n[u++]=d)}}r.push(o)}return{labels:t,sizes:r}}function Ah(a,e,t,r,n){const s=_h(e,t),i=s.sizes.length;if(i<=1)return a.initializeNativeUmapSpectral(e,t,r).values;const o=new Float64Array(t*r),u=bh(n);if(i>2*r){for(let p=0;p<o.length;p+=1)o[p]=20*u()-10;return o}const c=Math.ceil(i/2),l=s.sizes.map(p=>new Int32Array(p)),f=new Int32Array(i);for(let p=0;p<t;p+=1){const h=s.labels[p];l[h][f[h]++]=p}const d=new Int32Array(t);for(let p=0;p<i;p+=1){const h=l[p],g=h.length,A=p<c?p:p-c,m=p<c?1:-1,_=p<c?p+c:p-c,b=(i-(_<i?2:1)>0?Math.SQRT2:2)/2;let y;if(g>=2*r&&g>r+1){for(let v=0;v<g;v+=1)d[h[v]]=v;try{y=a.initializeNativeUmapSpectral(wh(e,h,d),g,r).values}catch{y=void 0}}let E=0;if(y!==void 0){let v=0;for(let P=0;P<y.length;P+=1)v=Math.max(v,Math.abs(y[P]));v>0&&Number.isFinite(v)?E=b/v:y=void 0}for(let v=0;v<g;v+=1){const P=h[v]*r;for(let k=0;k<r;k+=1){const S=y===void 0?b*(2*u()-1):y[v*r+k]*E;o[P+k]=S+(k===A?m:0)}}}return o}function wh(a,e,t){const r=new Int32Array(e.length+1);for(let u=0;u<e.length;u+=1){const c=e[u];r[u+1]=r[u]+a.rowOffsets[c+1]-a.rowOffsets[c]}const n=r[e.length],s=new Int32Array(n),i=new Float32Array(n);let o=0;for(let u=0;u<e.length;u+=1){const c=e[u],l=a.rowOffsets[c+1];for(let f=a.rowOffsets[c];f<l;f+=1)s[o]=t[a.columnIndices[f]],i[o]=a.values[f],o+=1}return{rowOffsets:r,columnIndices:s,values:i}}function bh(a){let e=a>>>0;return()=>{e=e+1831565813>>>0;let t=e;return t=Math.imul(t^t>>>15,t|1),t^=t+Math.imul(t^t>>>7,t|61),((t^t>>>14)>>>0)/4294967296}}const Bo=40,yh=60,vh=1.932808397545408,Eh=.7904949735905139,Ph=20,ui=10,kh=.875;async function Bh(a,e,t,r,n,s,i,o){if(xh(a,e,t),Ge(i),e<10)return{labels:new Int32Array(e),projection:new Float32Array,stats:{count:e,outputDimension:0,epochCount:0,retainedEdgeCount:0,neighborMs:0,fuzzyGraphMs:0,spectralMs:0,initializationMs:0,layoutMs:0,hdbscanMs:0,peakWorkingBytes:0,layoutWorkerCount:s.workerCount,layoutSharedMemoryBytes:0}};const u=Math.min(yh,e-2),c=e<=1e4?500:200,l=Math.min(Bo,e);let f=performance.now();const d=await o;Ge(i);let p=d!==void 0&&d.neighborCount===l&&d.indices.length===e*l&&d.distances.length===e*l?d:n.buildNativeUmapCosineKnn(a,e,t,l,r);const h=Tt(f);Ge(i),f=performance.now();let g=n.buildNativeUmapFuzzyGraph(p,e);const A=Tt(f);p={indices:new Int32Array,distances:new Float32Array,neighborCount:0};const m=Sh(g,e,c);g=void 0,Ge(i),f=performance.now();const _=Ah(n,m,e,u,r),w=Tt(f);Ge(i),f=performance.now();const b=n.initializeNativeUmapLayout(_,e,u,r,e>=4096),y=Tt(f);Ge(i);const E=await s.optimize({embedding:b.embedding,rngState:b.rngState,rowOffsets:m.rowOffsets,tail:m.columnIndices,epochsPerSample:m.epochsPerSample,vertexCount:e,dimension:u,epochCount:c,a:vh,b:Eh},i);Ge(i),f=performance.now();const v=n.clusterHdbscanF64Semantics(E.projection,e,u,Ph,ui),P=Tt(f);return mo(v,a,e,t,ui),_o(v,a,e,t,kh),Ao(v),Ge(i),{labels:v,projection:E.projection,stats:{count:e,outputDimension:u,epochCount:c,retainedEdgeCount:m.values.length,neighborMs:h,fuzzyGraphMs:A,spectralMs:w,initializationMs:y,layoutMs:E.layoutMs,hdbscanMs:P,layoutWorkerCount:E.workerCount,layoutSharedMemoryBytes:E.sharedMemoryBytes,peakWorkingBytes:Ch(e,u,m.values.length,l)}}}function Sh(a,e,t){if(a.rowOffsets.length!==e+1||a.columnIndices.length!==a.values.length||a.rowOffsets[0]!==0||a.rowOffsets[e]!==a.values.length||!Number.isSafeInteger(t)||t<=0)throw new RangeError("native UMAP fuzzy CSR shape is invalid");let r=0;for(const f of a.values){if(!Number.isFinite(f)||f<0)throw new RangeError("native UMAP fuzzy graph has an invalid weight");r=Math.max(r,f)}if(!(r>0))throw new RangeError("native UMAP fuzzy graph has no positive edges");const n=r/t;let s=0;for(const f of a.values)f!==0&&f>=n&&(s+=1);const i=new Int32Array(e+1),o=new Int32Array(s),u=new Float32Array(s),c=new Float64Array(s);let l=0;for(let f=0;f<e;f+=1){const d=a.rowOffsets[f],p=a.rowOffsets[f+1];if(d<0||p<d||p>a.values.length)throw new RangeError("native UMAP fuzzy CSR offsets are invalid");for(let h=d;h<p;h+=1){const g=a.values[h];if(g===0||g<n)continue;const A=a.columnIndices[h];if(A<0||A>=e)throw new RangeError("native UMAP fuzzy CSR column is invalid");i[f+1]=i[f+1]+1,o[l]=A,u[l]=g;const m=Math.fround(g/r),_=Math.fround(t*m);c[l]=t/_,l+=1}}for(let f=0;f<e;f+=1)i[f+1]=i[f+1]+i[f];if(l!==s)throw new Error("native UMAP retained-edge count changed while compacting");return{rowOffsets:i,columnIndices:o,values:u,epochsPerSample:c}}function Ch(a,e,t,r){for(const[l,f]of[["count",a],["outputDimension",e],["retainedEdgeCount",t],["neighborCount",r]])if(!Number.isSafeInteger(f)||f<0)throw new RangeError(`${l} must be a non-negative safe integer`);const n=a*e,s=a*r;if(!Number.isSafeInteger(n)||!Number.isSafeInteger(s))throw new RangeError("native UMAP working set exceeds safe integer range");const i=(a+1)*Int32Array.BYTES_PER_ELEMENT+t*(Int32Array.BYTES_PER_ELEMENT+Float32Array.BYTES_PER_ELEMENT)+a*2*Float32Array.BYTES_PER_ELEMENT,o=(a+1)*Int32Array.BYTES_PER_ELEMENT+t*(Int32Array.BYTES_PER_ELEMENT+Float32Array.BYTES_PER_ELEMENT+Float64Array.BYTES_PER_ELEMENT),u=n*(Float64Array.BYTES_PER_ELEMENT+Float32Array.BYTES_PER_ELEMENT)+(e+1)*Float64Array.BYTES_PER_ELEMENT+3*BigInt64Array.BYTES_PER_ELEMENT,c=s*(Int32Array.BYTES_PER_ELEMENT+Float32Array.BYTES_PER_ELEMENT);return Math.max(i+o,o+u,c+i)}function Tt(a){return Math.max(0,performance.now()-a)}function Ge(a){if(a?.aborted===!0)throw new DOMException(a.reason instanceof Error?a.reason.message:"Native UMAP clustering aborted","AbortError")}function xh(a,e,t){if(!Number.isSafeInteger(e)||e<0||!Number.isSafeInteger(t)||t<=0||a.length!==e*t)throw new RangeError("native clustering input shape is invalid")}const ci=65536,Mh=16*1024*1024,$h=2*1024*1024*1024,Hr=8,So=128,Lh=1397445965,Th=2,Co=131072,xo=65536,Mo=64,jr=104,Yr=6,li=1,Dh=5e3,Rh=0,Ih=1,fi=2,Uh=3,Nh=4,Fh=5,zh=10,ba=new Map;function Oh(a){const e=ba.get(a);if(e!==void 0)return e;const t=(async()=>{const r=await fetch(a);if(!r.ok)throw new Error(`HTTP ${r.status} fetching threaded UMAP layout Wasm`);try{return await WebAssembly.compileStreaming(r.clone())}catch{return WebAssembly.compile(await r.arrayBuffer())}})();return ba.set(a,t),t.catch(()=>{ba.get(a)===t&&ba.delete(a)}),t}function Gh(a,e){return new Worker(a,{type:"module",name:`senko-umap-layout-${e}`})}function Wh(){const a=typeof navigator>"u"?1:navigator.hardwareConcurrency,e=Number.isFinite(a)&&a>0?Math.floor(a):1;return Math.min(e,Hr)}function qh(a){const e=a??Wh();if(!Number.isSafeInteger(e)||e<1||e>Hr)throw new RangeError(`Threaded UMAP worker count must be an integer from 1 to ${Hr}`);return e}function Vr(a,e){return Math.ceil(a/e)*e}function We(a,e,t,r){const n=Vr(e,Mo),s=t*r,i=n+s;if(!Number.isSafeInteger(s)||!Number.isSafeInteger(i)||i>4294967295)throw new RangeError("Threaded UMAP layout memory plan is too large");return a.push(n),i}function Qh(a,e,t,r){let n=Vr(Co+a*xo,Mo);const s=[n];n+=So,n=We(s,n,e*t,Float32Array.BYTES_PER_ELEMENT),n=We(s,n,e+1,Uint32Array.BYTES_PER_ELEMENT),n=We(s,n,r,Int32Array.BYTES_PER_ELEMENT),n=We(s,n,r,Float64Array.BYTES_PER_ELEMENT),n=We(s,n,3,BigInt64Array.BYTES_PER_ELEMENT),n=We(s,n,r,Float64Array.BYTES_PER_ELEMENT),n=We(s,n,r,Float64Array.BYTES_PER_ELEMENT),n=We(s,n,e*3,BigInt64Array.BYTES_PER_ELEMENT);const i=Vr(Math.max(n,Mh),ci);if(s.length!==zh-1||i>$h)throw new RangeError("Threaded UMAP layout memory plan is too large");return s.push(i),{offsets:s,header:s[0],embedding:s[1],rowOffsets:s[2],tail:s[3],epochsPerSample:s[4],rngSeed:s[5],totalBytes:i,pageCount:i/ci}}function Hh(a){const{embedding:e,rngState:t,rowOffsets:r,tail:n,epochsPerSample:s,vertexCount:i,dimension:o,epochCount:u,a:c,b:l}=a,f=a.gamma??1,d=a.negativeSampleRate??5;if(!Number.isSafeInteger(i)||i<1||i>2147483647||!Number.isSafeInteger(o)||o<1||o>2147483647||!Number.isSafeInteger(u)||u<1||u>4294967295)throw new RangeError("Invalid threaded UMAP layout dimensions");const p=i*o;if(!Number.isSafeInteger(p)||e.length!==p)throw new RangeError(`Expected ${p} embedding values, received ${e.length}`);const h=n.length;if(h<1||h>2147483647||r.length!==i+1||s.length!==h)throw new RangeError("Threaded UMAP edge arrays have mismatched lengths");if(r[0]!==0||r[i]!==h)throw new RangeError("Threaded UMAP CSR endpoints are invalid");for(let g=0;g<i;g+=1){const A=r[g],m=r[g+1];if(!Number.isSafeInteger(A)||!Number.isSafeInteger(m)||A<0||m<A||m>h)throw new RangeError(`Invalid threaded UMAP CSR row ${g}`)}if(t.length!==3)throw new RangeError(`Expected three UMAP RNG words, received ${t.length}`);if(!Number.isFinite(c)||c<=0||!Number.isFinite(l)||l<=0||!Number.isFinite(f)||f<0||!Number.isFinite(d)||d<=0)throw new RangeError("Invalid threaded UMAP layout numeric parameters");for(let g=0;g<e.length;g+=1)if(!Number.isFinite(e[g]))throw new RangeError(`Embedding value ${g} is not finite`);for(let g=0;g<h;g+=1){const A=n[g],m=s[g];if(A<0||A>=i||!Number.isFinite(m)||m<=0)throw new RangeError(`Invalid threaded UMAP edge ${g}`)}return{embedding:e,rngState:t,rowOffsets:r,tail:n,epochsPerSample:s,vertexCount:i,dimension:o,edgeCount:h,epochCount:u,a:c,b:l,gamma:f,negativeSampleRate:d}}function jh(a,e,t,r){const n=new DataView(a.buffer,e.header,So),s=(i,o)=>{n.setUint32(i,o,!0)};s(0,Lh),s(4,Th),s(8,e.totalBytes),s(12,t),s(16,r.vertexCount),s(20,r.dimension),s(24,r.edgeCount),s(28,r.epochCount);for(let i=1;i<=8;i+=1)s(28+i*4,e.offsets[i]);s(64,0),s(68,0),n.setFloat64(72,r.a,!0),n.setFloat64(80,r.b,!0),n.setFloat64(88,r.gamma,!0),n.setFloat64(96,r.negativeSampleRate,!0),new Int32Array(a.buffer,e.header+jr,Yr).fill(0),new Float32Array(a.buffer,e.embedding,r.embedding.length).set(r.embedding),new Uint32Array(a.buffer,e.rowOffsets,r.vertexCount+1).set(r.rowOffsets),new Int32Array(a.buffer,e.tail,r.tail.length).set(r.tail),new Float64Array(a.buffer,e.epochsPerSample,r.epochsPerSample.length).set(r.epochsPerSample),new BigInt64Array(a.buffer,e.rngSeed,3).set(r.rngState)}function Er(a){const e=a instanceof Error?a.message:"Threaded UMAP layout aborted";return new DOMException(e,"AbortError")}function Yh(a){return a instanceof Error?a:new Error(String(a))}function Vh(){const n=new Float32Array(30720);for(let u=0;u<512;u+=1)for(let c=0;c<60;c+=1)n[u*60+c]=Math.fround(Math.sin(u*.071+c*.113)*.5+Math.cos(u*.037-c*.053)*.25);const s=new Int32Array(513),i=new Int32Array(8192),o=new Float64Array(8192);for(let u=0;u<512;u+=1){s[u]=u*16;for(let c=0;c<16;c+=1){const l=u*16+c;i[l]=(u+1+c*17+u%7)%512,o[l]=1+l%7*.5}}return s[512]=8192,{embedding:n,rngState:new BigInt64Array([42n,43n,44n]),rowOffsets:s,tail:i,epochsPerSample:o,vertexCount:512,dimension:60,epochCount:40,a:1.932808397545408,b:.7904949735905139}}function Kh(a){if(typeof a!="object"||a===null)return!1;const e=a;return(e.type==="complete"||e.type==="error")&&Number.isSafeInteger(e.jobId)&&Number.isSafeInteger(e.workerId)}class Ln{workerCount;module;workers=[];nextJobId=1;activeJob;warmupPromise;warmed=!1;disposed=!1;brokenError;workersTerminated=!1;activeSharedBytesValue=0;peakSharedBytesValue=0;constructor(e,t,r){this.module=e,this.workerCount=t;try{for(let n=0;n<t;n+=1){const s=r(n),i=c=>{this.handleWorkerMessage(n,c.data)},o=c=>{c.preventDefault(),this.handleWorkerFailure(n,new Error(c.message||`UMAP layout worker ${n} failed`))},u=()=>{this.handleWorkerFailure(n,new Error(`UMAP layout worker ${n} sent an invalid message`))};s.addEventListener("message",i),s.addEventListener("error",o),s.addEventListener("messageerror",u),this.workers.push({worker:s,messageListener:i,errorListener:o,messageErrorListener:u})}}catch(n){throw this.terminateWorkers(),n}}static async create(e){if(typeof SharedArrayBuffer>"u"||typeof WebAssembly.Memory!="function")throw new Error("Threaded UMAP layout requires shared WebAssembly memory");const[t,r]=await Promise.all([Oh(e.wasmUrl),Promise.resolve(qh(e.workerCount))]),n=new Ln(t,r,s=>Gh(e.workerUrl,s));try{return await n.warmup(),n}catch(s){throw n.dispose(),s}}get memoryStats(){return{activeSharedBytes:this.activeSharedBytesValue,peakSharedBytes:this.peakSharedBytesValue}}resetMemoryStats(){if(this.assertUsable(),this.activeJob!==void 0)throw new Error("Cannot reset threaded UMAP memory stats during an active job");this.peakSharedBytesValue=this.activeSharedBytesValue}async warmup(){if(this.assertUsable(),!this.warmed)return this.warmupPromise??=this.execute(Vh(),void 0).then(()=>{this.warmed=!0}),this.warmupPromise}optimize(e,t){if(this.assertUsable(),!this.warmed)throw new Error("Threaded UMAP layout pool has not finished warming up");return this.execute(e,t)}dispose(){if(this.disposed)return;this.disposed=!0;const e=this.activeJob;e!==void 0&&(this.cancelJob(e),this.finalizeRejectedJob(e,new Error("Threaded UMAP layout pool was disposed"))),this.terminateWorkers()}execute(e,t){if(this.assertUsable(),this.activeJob!==void 0)return Promise.reject(new Error("Threaded UMAP layout already has an active job"));if(t?.aborted===!0)return Promise.reject(Er(t.reason));const r=Hh(e),n=Qh(this.workerCount,r.vertexCount,r.dimension,r.edgeCount),s=new WebAssembly.Memory({initial:n.pageCount,maximum:n.pageCount,shared:!0}),i=s.buffer.byteLength;if(!(s.buffer instanceof SharedArrayBuffer)||i!==n.totalBytes)throw new Error("Could not allocate exact shared UMAP layout memory");return jh(s,n,this.workerCount,r),new Promise((u,c)=>{const l=this.nextJobId;this.nextJobId+=1;const f=t===void 0?void 0:()=>{const h=this.activeJob;h?.id===l&&(h.abortRequested=!0,this.cancelJob(h),this.startSettleTimer(h))},d={id:l,expectedEpochs:r.epochCount,outputLength:r.embedding.length,startedAt:performance.now(),pendingWorkers:new Set(Array.from({length:this.workerCount},(h,g)=>g)),workerStatuses:Array.from({length:this.workerCount},()=>0),resolve:u,reject:c,signal:t,abortListener:f,memory:s,plan:n,failure:void 0,abortRequested:!1,settleTimer:void 0};this.activeJob=d,this.activeSharedBytesValue=n.totalBytes,this.peakSharedBytesValue=Math.max(this.peakSharedBytesValue,n.totalBytes),t?.addEventListener("abort",f,{once:!0}),t?.aborted===!0&&f();let p=0;for(;p<this.workerCount;p+=1){const h={type:"run",jobId:l,workerId:p,memory:s,stackTop:Co+(p+1)*xo,headerPtr:n.header,workerCount:this.workerCount,vertexCount:r.vertexCount,dimension:r.dimension,edgeCount:r.edgeCount,planOffsets:n.offsets,...l===1?{module:this.module}:{}};try{this.workers[p].worker.postMessage(h)}catch(g){d.pendingWorkers.delete(p),this.recordWorkerFailure(d,p,Yh(g)),p+=1;break}}for(let h=p;h<this.workerCount;h+=1)d.pendingWorkers.delete(h);this.maybeFinishJob(d)})}handleWorkerMessage(e,t){const r=this.activeJob;if(r!==void 0){if(!Kh(t)){r.pendingWorkers.has(e)&&(r.pendingWorkers.delete(e),this.recordWorkerFailure(r,e,new Error(`UMAP layout worker ${e} sent an invalid response`)),this.maybeFinishJob(r));return}if(t.jobId===r.id){if(t.workerId!==e||!r.pendingWorkers.has(e)){r.pendingWorkers.delete(e),this.recordWorkerFailure(r,e,new Error(`Invalid completion from UMAP layout worker ${e}`)),this.maybeFinishJob(r);return}r.pendingWorkers.delete(e),t.type==="error"?this.recordWorkerFailure(r,e,new Error(`UMAP layout worker ${e} failed: ${t.error}`)):Number.isFinite(t.status)?r.workerStatuses[e]=t.status:this.recordWorkerFailure(r,e,new Error(`UMAP layout worker ${e} returned no status`)),this.maybeFinishJob(r)}}}handleWorkerFailure(e,t){const r=this.activeJob;if(r===void 0){this.breakPool(t);return}r.pendingWorkers.has(e)&&r.pendingWorkers.delete(e),this.recordWorkerFailure(r,e,t),this.maybeFinishJob(r)}recordWorkerFailure(e,t,r){e.failure??=new Error(`Threaded UMAP layout worker ${t} failed: ${r.message}`),this.cancelJob(e),this.startSettleTimer(e)}cancelJob(e){const t=e.memory,r=e.plan;if(t===void 0||r===void 0)return;const n=new Int32Array(t.buffer,r.header+jr,Yr);Atomics.store(n,fi,1),Atomics.notify(n,Ih)}startSettleTimer(e){e.settleTimer??=setTimeout(()=>{if(this.activeJob?.id!==e.id)return;const t=e.failure??new Error("Threaded UMAP layout workers did not settle after cancel");this.breakPool(t),this.finalizeRejectedJob(e,e.abortRequested?Er(e.signal?.reason):t)},Dh)}maybeFinishJob(e){if(this.activeJob?.id!==e.id||e.pendingWorkers.size!==0)return;if(e.failure!==void 0){this.breakPool(e.failure),this.finalizeRejectedJob(e,e.failure);return}if(e.abortRequested){this.finalizeRejectedJob(e,Er(e.signal?.reason));return}const t=e.memory,r=e.plan;if(t===void 0||r===void 0){const d=new Error("Threaded UMAP layout job lost its memory");this.breakPool(d),this.finalizeRejectedJob(e,d);return}const n=new Int32Array(t.buffer,r.header+jr,Yr),s=Atomics.load(n,Uh),i=Atomics.load(n,Nh),o=Atomics.load(n,Rh),u=Atomics.load(n,fi),c=Atomics.load(n,Fh);if(e.workerStatuses.some(d=>d!==li)||s!==li||i!==e.expectedEpochs||o!==0||u!==0||c!==0){const d=new Error(`Threaded UMAP layout returned status ${s}, ${i}/${e.expectedEpochs} epochs, workers [${e.workerStatuses.join(", ")}], next row ${c}`);this.breakPool(d),this.finalizeRejectedJob(e,d);return}const l=new Float32Array(t.buffer,r.embedding,e.outputLength);for(let d=0;d<l.length;d+=1)if(!Number.isFinite(l[d])){const p=new Error(`Threaded UMAP layout output ${d} is not finite`);this.breakPool(p),this.finalizeRejectedJob(e,p);return}const f={projection:l.slice(),layoutMs:performance.now()-e.startedAt,workerCount:this.workerCount,sharedMemoryBytes:r.totalBytes};this.releaseJob(e),e.resolve(f)}finalizeRejectedJob(e,t){this.activeJob?.id===e.id&&(this.releaseJob(e),e.reject(t))}releaseJob(e){e.settleTimer!==void 0&&(clearTimeout(e.settleTimer),e.settleTimer=void 0),e.abortListener!==void 0&&e.signal?.removeEventListener("abort",e.abortListener),e.pendingWorkers.clear(),e.memory=void 0,e.plan=void 0,this.activeJob=void 0,this.activeSharedBytesValue=0}breakPool(e){this.brokenError??=e,this.terminateWorkers()}terminateWorkers(){if(!this.workersTerminated){this.workersTerminated=!0;for(const{worker:e,messageListener:t,errorListener:r,messageErrorListener:n}of this.workers)e.removeEventListener("message",t),e.removeEventListener("error",r),e.removeEventListener("messageerror",n),e.terminate()}}assertUsable(){if(this.disposed)throw new Error("Threaded UMAP layout pool is disposed");if(this.brokenError!==void 0)throw new Error(`Threaded UMAP layout pool is broken: ${this.brokenError.message}`)}}class Tn{constructor(e,t,r){this.exactKnn=r,this.kernels=e,this.layout=t}exactKnn;kernels;layout;disposed=!1;static async create(e){const[t,r]=await Promise.allSettled([Ht.create(e.wasmUrl),Ln.create(e.layout)]);if(t.status==="rejected"||r.status==="rejected")throw t.status==="fulfilled"&&t.value.dispose(),r.status==="fulfilled"&&r.value.dispose(),t.status==="rejected"?t.reason:r.status==="rejected"?r.reason:new Error("Failed to create browser clustering resources");return new Tn(t.value,r.value,e.exactKnnWorkerUrl===void 0||typeof Worker>"u"?void 0:new nh({wasmUrl:e.wasmUrl,workerUrl:e.exactKnnWorkerUrl}))}get memoryStats(){const e=this.kernels.memoryStats.heapBytes,t=this.layout.memoryStats,r=this.exactKnn?.heapBytes??0;return{heapBytes:e+t.peakSharedBytes+r,ordinaryWasmHeapBytes:e,activeSharedLayoutBytes:t.activeSharedBytes,peakSharedLayoutBytes:t.peakSharedBytes,exactKnnHeapBytes:r}}async warmup(){this.assertUsable(),this.exactKnn?.warmup()!==!0&&this.kernels.warmup(),await this.layout.warmup()}resetTransientMemoryStats(){this.assertUsable(),this.layout.resetMemoryStats()}beginEmbeddings(e){this.assertUsable(),this.exactKnn?.begin(e,Bo)}appendEmbeddings(e,t,r){this.exactKnn?.append(e,t,r)}cancelEmbeddings(){this.exactKnn?.cancel()}async clusterNativeUmap(e,t,r,n){this.assertUsable();const s=Xh();return Bh(e,t,r,s,this.kernels,this.layout,n,this.exactKnn?.finish(t))}dispose(){this.disposed||(this.disposed=!0,this.exactKnn?.dispose(),this.layout.dispose(),this.kernels.dispose())}assertUsable(){if(this.disposed)throw new Error("Browser clustering resources are disposed")}}function Xh(){if(globalThis.crypto===void 0)throw new Error("Native UMAP clustering requires a secure random source");return globalThis.crypto.getRandomValues(new Uint32Array(1))[0]}function Jh(a=$o()){const e=a?.memory;if(typeof e!="object"||e===null)return;const t=e.usedJSHeapSize;return Dn(t)?t:void 0}function Pr(a){if(typeof a!="object"||a===null||!("memoryStats"in a))return;const e=a.memoryStats;if(!(typeof e!="object"||e===null||!("heapBytes"in e)))return Dn(e.heapBytes)?e.heapBytes:void 0}class Zh{#e=$o();#r;#a=[];#t=0;#n=0;#s;#i;#o;constructor(e){pt("audioBlobBytes",e),this.#r={audioBlobBytes:e,audioBlobCopied:!1,wavReadBufferBytes:0,vadInputBatchBytes:0,vadLogitsBatchBytes:0,pcmCachePeakBytes:0,streamedPcmPeakBytes:0,camInputBatchBytes:0,camOutputBatchBytes:0,retainedEmbeddingsBytes:0,clusterLabelsBytes:0,clusteringPeakWorkingBytes:0}}setWasmHeapBytes(e){e!==void 0&&(pt("wasmHeapBytes",e),this.#s=Math.max(this.#s??0,e))}setKnownGpuBufferBytes(e){e!==void 0&&(pt("knownGpuBufferBytes",e),this.#i=Math.max(this.#i??0,e))}recordAllocation(e,t){pt(e,t),this.#r[e]=Math.max(this.#r[e],t)}setCurrentKnownCpuBytes(e){pt("currentKnownCpuBytes",e),this.#t=e,this.observeKnownCpuPeakBytes(e)}observeKnownCpuPeakBytes(e){pt("knownCpuPeakBytes",e),this.#n=Math.max(this.#n,e)}checkpoint(e,t){const r=Jh(this.#e);r!==void 0&&(this.#o=Math.max(this.#o??0,r)),this.#a.push({stage:e,phase:t,knownCpuBytes:this.#t,...r===void 0?{}:{jsHeapBytes:r}})}summary(){return{knownCpuPeakBytes:this.#n,...this.#s===void 0?{}:{wasmHeapBytes:this.#s},...this.#i===void 0?{}:{knownGpuBufferBytes:this.#i},...this.#o===void 0?{}:{jsHeapPeakBytes:this.#o},allocations:{...this.#r},checkpoints:[...this.#a]}}}function $o(){if(!(typeof performance>"u"))return performance}function Dn(a){return typeof a=="number"&&Number.isSafeInteger(a)&&a>=0}function pt(a,e){if(!Dn(e))throw new RangeError(`${a} must be a non-negative safe integer`)}const ed=1.5;class td{mergeGapSeconds;minSpeechSeconds;durationSeconds;shiftSeconds;allVadSegments=[];allSubsegments=[];pending;nextUnprocessedChunkTime=0;lastRawStart=Number.NEGATIVE_INFINITY;finished=!1;constructor(e={}){this.mergeGapSeconds=e.mergeGapSeconds??no,this.minSpeechSeconds=e.minSpeechSeconds??ro,this.durationSeconds=e.durationSeconds??ed,this.shiftSeconds=e.shiftSeconds??this.durationSeconds/2.5,hi(this.mergeGapSeconds,"VAD merge gap"),hi(this.minSpeechSeconds,"VAD minimum speech duration"),di(this.durationSeconds,"subsegment duration"),di(this.shiftSeconds,"subsegment shift")}consumeBatch(e,t){if(this.assertOpen(),!Number.isFinite(t)||t<this.nextUnprocessedChunkTime)throw new RangeError("The next unprocessed VAD chunk time must be finite and monotonic");const r=[],n=[];for(const s of e)this.validateRawSegment(s,t),this.consumeRawSegment(s,r,n),this.lastRawStart=s.start;return this.nextUnprocessedChunkTime=t,this.pending!==void 0&&t-this.pending.end>this.mergeGapSeconds&&this.finalizePending(r,n),{finalizedVadSegments:r,emittedSubsegments:n}}earliestPendingWindowStart(){const e=this.pending;if(e!==void 0)return Math.min(e.nextWindowStart,e.end-this.durationSeconds)}get windowSeconds(){return this.durationSeconds}get watermarkSeconds(){return this.nextUnprocessedChunkTime}finish(){this.assertOpen();const e=[],t=[];return this.pending!==void 0&&this.finalizePending(e,t),this.finished=!0,{finalizedVadSegments:e,emittedSubsegments:t,vadSegments:this.allVadSegments.slice(),subsegments:this.allSubsegments.slice()}}consumeRawSegment(e,t,r){const n=this.pending;n===void 0?this.pending={start:e.start,end:e.end,nextWindowStart:e.start}:e.start-n.end<=this.mergeGapSeconds?n.end=Math.max(n.end,e.end):(this.finalizePending(t,r),this.pending={start:e.start,end:e.end,nextWindowStart:e.start}),this.emitStableWindows(r)}emitStableWindows(e){const t=this.pending;if(!(t===void 0||t.end-t.start<this.minSpeechSeconds))for(;t.nextWindowStart+this.durationSeconds<t.end;){const r=t.nextWindowStart;this.emitSubsegment(r,r+this.durationSeconds,e),t.nextWindowStart+=this.shiftSeconds}}finalizePending(e,t){const r=this.pending;if(r===void 0)return;const n={start:Math.max(0,r.start),end:r.end};if(n.end-n.start>=this.minSpeechSeconds){if(this.emitStableWindows(t),r.nextWindowStart<n.end){const s=Math.min(n.end-this.durationSeconds,r.nextWindowStart);this.emitSubsegment(s,n.end,t)}this.allVadSegments.push(n),e.push(n)}this.pending=void 0}emitSubsegment(e,t,r){const n={index:this.allSubsegments.length,start:e,end:t};this.allSubsegments.push(n),r.push(n)}validateRawSegment(e,t){if(!Number.isFinite(e.start)||!Number.isFinite(e.end)||e.start<0||!(e.end>e.start))throw new RangeError("Decoded VAD segments must be finite, positive intervals");if(e.start<this.lastRawStart)throw new RangeError("Decoded VAD segments must be chronological");if(e.start<this.nextUnprocessedChunkTime||e.start>=t||e.end>t)throw new RangeError("Decoded VAD segments must lie between consecutive chunk watermarks")}assertOpen(){if(this.finished)throw new Error("The incremental VAD reducer has already finished")}}function hi(a,e){if(!Number.isFinite(a)||a<0)throw new RangeError(`${e} must be finite and non-negative`)}function di(a,e){if(!Number.isFinite(a)||a<=0)throw new RangeError(`${e} must be finite and positive`)}const ad=4,rd=.78;function Rn(a){return`SPEAKER_${String(a+1).padStart(2,"0")}`}function Lo(a){const e=new Set;for(let t=0;t<a.length;t+=1){const r=a[t];if(r===void 0||!Number.isSafeInteger(r))throw new TypeError(`Cluster label at index ${t} is not a safe integer`);e.add(r)}return[...e].sort((t,r)=>t-r)}function nd(a){const e=Lo(a),t=new Map;e.forEach((n,s)=>t.set(n,s));const r=new Int32Array(a.length);for(let n=0;n<a.length;n+=1){const s=a[n];if(s===void 0)throw new TypeError(`Missing cluster label at index ${n}`);const i=t.get(s);if(i===void 0)throw new Error(`Failed to normalize cluster label at index ${n}`);r[n]=i}return r}function sd(a){const e=[];let t;for(const n of a)t===void 0?t=n:t.speaker===n.speaker&&n.startSeconds-t.endSeconds<=ad?t.endSeconds=n.endSeconds:(e.push(t),t=n);t!==void 0&&e.push(t);let r=0;for(;r<e.length;){const n=e[r];if(n===void 0)break;if(n.endSeconds-n.startSeconds<=rd){if(r>0&&r<e.length-1){const s=e[r-1],i=e[r+1];s!==void 0&&i!==void 0&&s.speaker===i.speaker&&(s.endSeconds=i.endSeconds,e.splice(r+1,1))}e.splice(r,1)}else r+=1}return e}function id(a,e,t,r){const n=Array.from({length:r},()=>new Float32Array(e)),s=new Uint32Array(r);for(let o=0;o<t.length;o+=1){const u=t[o];if(u===void 0)throw new Error(`Missing normalized label at index ${o}`);const c=n[u];if(c===void 0)throw new Error(`Normalized label ${u} is out of range`);s[u]=(s[u]??0)+1;const l=o*e;for(let f=0;f<e;f+=1){const d=a[l+f];if(d===void 0)throw new Error("Embedding tensor ended unexpectedly");c[f]=(c[f]??0)+d}}const i={};return n.forEach((o,u)=>{const c=s[u];if(c===void 0||c===0)throw new Error(`Cluster ${u} contains no embeddings`);for(let l=0;l<o.length;l+=1)o[l]=(o[l]??0)/c;i[Rn(u)]=o}),i}function od(a,e){const t=[];for(let r=0;r<a.length;r+=1){const n=a[r],s=e[r];if(n===void 0||s===void 0)throw new Error(`Missing subsegment data at index ${r}`);let i=Math.max(0,n.start);const o=Math.max(0,n.end),u=Rn(s),c=t[t.length-1];if(c===void 0)t.push({startSeconds:i,endSeconds:o,speaker:u});else if(u===c.speaker)i>c.endSeconds?t.push({startSeconds:i,endSeconds:o,speaker:u}):c.endSeconds=o;else{if(i<c.endSeconds){const l=Math.max(0,(c.endSeconds+i)/2);c.endSeconds=l,i=l}t.push({startSeconds:i,endSeconds:o,speaker:u})}}return t}function ud(a,e,t){if(e.length!==t.length)throw new RangeError(`Expected one cluster label per subsegment; got ${e.length} labels and ${t.length} subsegments`);if(e.length===0){if(a.length!==0)throw new RangeError("Embeddings must be empty when there are no cluster labels");return{normalizedLabels:new Int32Array,rawSegments:[],mergedSegments:[],centroids:{},rawSpeakerCount:0,speakerCount:0}}if(a.length===0||a.length%e.length!==0)throw new RangeError(`Embedding tensor length ${a.length} is not divisible by row count ${e.length}`);const r=nd(e),n=Lo(e),s=a.length/e.length,i=id(a,s,r,n.length),o=od(t,r),u=sd(o),c=new Map;for(const h of o){const g=h.endSeconds-h.startSeconds;c.set(h.speaker,(c.get(h.speaker)??0)+g)}const l=[...c.entries()].sort((h,g)=>g[1]-h[1]),f=new Map;l.forEach(([h],g)=>{f.set(h,Rn(g))});const d=new Set;for(const h of[...o,...u]){if(d.has(h))continue;const g=f.get(h.speaker);if(g===void 0)throw new Error(`No rank exists for ${h.speaker}`);h.speaker=g,d.add(h)}const p={};for(const[h,g]of f){const A=i[h];A!==void 0&&(p[g]=A)}return{normalizedLabels:r,rawSegments:o,mergedSegments:u,centroids:p,rawSpeakerCount:new Set(o.map(h=>h.speaker)).size,speakerCount:new Set(u.map(h=>h.speaker)).size}}const cd=2;class za extends Error{constructor(){super("Pipeline cancelled"),this.name="BrowserPipelineCancelledError"}}class rt extends Error{stage;constructor(e,t){super(wd(t),{cause:t}),this.name="BrowserPipelineStageError",this.stage=e}}function ld(a){return a.length>0&&a[a.length-1].end<1200?"spectral":"umap-hdbscan"}async function fd(a,e,t=jo,r={}){const n=()=>performance.now(),s=[],i=!(a instanceof Blob),o=new Zh(i?0:a.size);o.setKnownGpuBufferBytes(e.knownGpuBufferBytes),o.checkpoint("pipeline","start"),le(r.signal);const u=n(),c=r.nativeUmapClustering;let l,f,d;try{const p=e.vad,h=e.embedding;gd(p,h,t);try{if(r.fbankWasmUrl===void 0)throw new Error("FBank Wasm URL was not provided");l=await Qt.create(r.fbankWasmUrl),d=Pr(l),o.setWasmHeapBytes(gi(d,Pr(c))),le(r.signal)}catch(B){at("fbank",B,r.signal)}o.checkpoint("decode","start"),r.onStageStarted?.({stage:"decode"});const g=n();let A;try{A=a instanceof Blob?Tf(await Wa.open(a)):a,le(r.signal)}catch(B){at("decode",B,r.signal)}const m=B=>{const $={stage:"decode",elapsedMs:Dt(n,g),metrics:{durationSeconds:B/je,sampleRate:je,channelCount:1,sampleCount:B}};gt($,s,r),o.checkpoint("decode","complete")};A.knownSampleCount!==void 0&&m(A.knownSampleCount);const _=A.reusableReadBufferBytes;o.recordAllocation("wavReadBufferBytes",_);const w=A.knownSampleCount===void 0?Number.POSITIVE_INFINITY:so(A.knownSampleCount).length,b=w===0?0:p.batchSize*p.chunkSamples*Float32Array.BYTES_PER_ELEMENT,y=w===0?0:p.batchSize*p.outputFrames*p.outputClasses*Float32Array.BYTES_PER_ELEMENT;o.recordAllocation("vadInputBatchBytes",b),o.recordAllocation("vadLogitsBatchBytes",y),o.setCurrentKnownCpuBytes(_+b+y),o.checkpoint("vad","start"),r.onStageStarted?.({stage:"vad"}),o.checkpoint("fbank","start"),o.checkpoint("embedding","start"),r.onStageStarted?.({stage:"fbank"}),r.onStageStarted?.({stage:"embedding"});let E=0,v=0,P=0,k=0,S=0,C=0;const L=pd(h),z=i?Number.POSITIVE_INFINITY:2,pe=h.batchSize*h.frames*h.featureDim,R=pe*Float32Array.BYTES_PER_ELEMENT,T=h.batchSize*h.embeddingDim*Float32Array.BYTES_PER_ELEMENT,I=new td({durationSeconds:t.embeddingWindowSeconds,shiftSeconds:t.embeddingShiftSeconds}),O=[];let N=O;const ae=kl(A,p)[Symbol.asyncIterator](),q=()=>{if(!i)return;let B=I.watermarkSeconds-I.windowSeconds;const $=I.earliestPendingWindowStart();$!==void 0&&(B=Math.min(B,$));const j=O[oe];j!==void 0&&(B=Math.min(B,j.start));const U=B-cd;U>0&&A.release(Math.floor(U*je))};let M,Q=[];const W=[],ge=[];let K=0,x=0,me=0,Ue,oe=0,_e=0,Be;r.nativeUmapClustering?.beginEmbeddings?.(h.embeddingDim);const ct=B=>{const $=(f?.stats.peakCachedSamples??0)*Float32Array.BYTES_PER_ELEMENT,j=Q.length*R,U=W.length*T,Se=K+(Be?.byteLength??0);o.observeKnownCpuPeakBytes(_+(B?b+y:0)+$+j+U+Se)},Qa=B=>{if(!(Q.length>0)){if(B<=0||B>2)throw new RangeError(`Invalid CAM++ host slot count: ${B}`);if(l===void 0)throw new Error("FBank is not initialized");f=new yf(A,l),Q=Array.from({length:B},()=>new Float32Array(pe)),ct(M!==void 0)}},St=async()=>{const B=W.shift();if(B===void 0)throw new Error("CAM++ pending-run queue is unexpectedly empty");const $=await dd(B,h,Be,r.signal,Ue,r.nativeUmapClustering);k+=$.attributedElapsedMs,Ue=$.coveredUntilMs,C+=1,$.chunk!==void 0&&(ge.push($.chunk),K+=$.chunk.values.byteLength,x=Math.max(x,K)),ct(M!==void 0)},Ae=async(B,$)=>{let j=0;for(;oe<N.length&&j<B;){const U=N.length-oe;if(!$&&U<h.batchSize)break;const Se=Math.min(h.batchSize,U);if(Q.length===0){const re=Math.ceil(U/h.batchSize);Qa($?Math.min(2,re):2)}const Ka=_e%Q.length,Xa=Q[Ka],Gn=W.findIndex(re=>re.featureSlot===Ka);if(Gn>0)throw new Error("CAM++ host feature slots lost FIFO ordering");Gn===0&&await St(),Xa.fill(0);const Wo=N.slice(oe,oe+Se).map(re=>vf(re.start,re.end,re.index)),qo=f.extract(Wo)[Symbol.asyncIterator]();for(let re=0;re<Se;re+=1){const Qo=n();try{le(r.signal);const oa=await qo.next();if(oa.done)throw new Error(`FBank stream ended after ${re} of ${Se} windows`);const lt=oa.value.features;if(lt.binCount!==h.featureDim)throw new Error(`FBank produced ${lt.binCount} bins; CAM++ expects ${h.featureDim}`);md(lt.data,lt.frameCount,lt.binCount,Xa,re,h.frames),S+=lt.frameCount,le(r.signal)}catch(oa){at("fbank",oa,r.signal)}finally{P+=Dt(n,Qo)}}for(;W.length>=L;)await St();W.push(hd(h,Xa,oe,Se,Ka,n)),me=Math.max(me,W.length),oe+=Se,_e+=1,j+=1,ct(M!==void 0)}},na=async()=>{const B=M;if(B===void 0)throw new Error("VAD batch queue is unexpectedly empty");const $=await B.outcome;M=void 0,E+=Math.max(0,$.completedAtMs-B.startedAtMs);try{if(!$.ok)throw $.error;if($.result.done){if(v===0&&i)return;throw new Error("VAD stream ended before all advertised chunks ran")}le(r.signal);const j=$.result.value,U=I.consumeBatch(j.rawSegments,j.nextUnprocessedChunkTime);O.push(...U.emittedSubsegments),v+=1;const Se=Math.min(j.completedChunks*p.chunkSamples,A.knownSampleCount??Number.POSITIVE_INFINITY);return r.onAudioProgress?.({processedSamples:Se,estimatedSamples:A.estimatedSampleCount}),j}catch(j){at("vad",j,r.signal)}};let ue,Ha;try{if(w>0){M=pi(ae,n);let U=await na();for(;U!==void 0&&!U.final;)M=pi(ae,n),await Ae(z,!1),q(),U=await na()}if(await ae.return?.(),i){o.recordAllocation("streamedPcmPeakBytes",A.peakBufferedBytes??0);const U=A.knownSampleCount;if(U===void 0)throw new Error("Streamed audio ended without a known sample count");r.onInputComplete?.(U),m(U)}const B=I.finish();Ha=B.vadSegments,ue=B.subsegments,N=ue,le(r.signal);const $={stage:"vad",elapsedMs:E,metrics:{modelRuns:v,regionCount:Ha.length,speechSeconds:Ad(Ha)}};gt($,s,r);const j=(f?.stats.peakCachedSamples??0)*Float32Array.BYTES_PER_ELEMENT;o.setCurrentKnownCpuBytes(_+j+Q.length*R+W.length*T+K),o.checkpoint("vad","complete"),Be=new Float32Array(ue.length*h.embeddingDim),x=Math.max(x,Be.byteLength+K),ct(!1);for(const U of ge)Be.set(U.values,U.batchStart*h.embeddingDim);for(ge.length=0,K=0,await Ae(Number.POSITIVE_INFINITY,!0);W.length>0;)await St();if(oe!==ue.length)throw new Error(`CAM++ embedded ${oe}/${ue.length} windows`)}catch(B){await Promise.all([...M===void 0?[]:[M.outcome],...W.map($=>$.outcome)]);try{await ae.return?.()}catch{}throw le(r.signal),B}const sa=Be,ia=sa.byteLength,Un=Q.length*R,Nn=me*T;o.recordAllocation("retainedEmbeddingsBytes",x),o.recordAllocation("camInputBatchBytes",Un),o.recordAllocation("camOutputBatchBytes",Nn),Q=[];const ja=(f?.stats.peakCachedSamples??0)*Float32Array.BYTES_PER_ELEMENT;o.recordAllocation("pcmCachePeakBytes",ja),o.observeKnownCpuPeakBytes(_+ja+Un+Nn+x),o.setCurrentKnownCpuBytes(_+ja+ia);const Io={stage:"fbank",elapsedMs:P,metrics:{frameCount:S,melBinCount:it,windowCount:ue.length}};gt(Io,s,r),o.checkpoint("fbank","complete");const Uo={stage:"embedding",elapsedMs:k,metrics:{batchCount:C,embeddingCount:ue.length,dimensions:h.embeddingDim}};gt(Uo,s,r),o.checkpoint("embedding","complete"),f===void 0?l?.dispose?.():f.dispose(),f=void 0,l=void 0,o.setCurrentKnownCpuBytes(_+ia);const Ya=ld(ue);o.checkpoint("clustering","start"),r.onStageStarted?.({stage:"clustering",clusteringAlgorithm:Ya});const No=n(),Fn=B=>{o.recordAllocation("clusteringPeakWorkingBytes",B),o.observeKnownCpuPeakBytes(_+ia+B)};let Ct,Va;try{if(Ya==="spectral")r.nativeUmapClustering?.cancelEmbeddings?.(),Ct=Of(sa,ue.length,h.embeddingDim,{onStats(B){Fn(B.peakWorkingBytes)}});else{if(r.nativeUmapClustering===void 0)throw new Error("Long-recording clustering resources are not initialized");const B=await r.nativeUmapClustering.clusterNativeUmap(sa,ue.length,h.embeddingDim,r.signal);Ct=B.labels,Va=B.stats,Fn(B.stats.peakWorkingBytes)}le(r.signal)}catch(B){at("clustering",B,r.signal)}o.setWasmHeapBytes(gi(d,Pr(c)));const zn=_d(Ct),Fo={stage:"clustering",elapsedMs:Dt(n,No),metrics:{algorithm:Ya,clusterCount:zn.clusterCount,noiseCount:zn.noiseCount,...Va===void 0?{}:{nativeUmap:Va}}};gt(Fo,s,r);const On=Ct.byteLength;o.recordAllocation("clusterLabelsBytes",On),o.setCurrentKnownCpuBytes(_+ia+On),o.checkpoint("clustering","complete"),o.checkpoint("postprocess","start"),r.onStageStarted?.({stage:"postprocess"});const zo=n();let xt;try{xt=ud(sa,Ct,ue),le(r.signal)}catch(B){at("postprocess",B,r.signal)}const Oo={stage:"postprocess",elapsedMs:Dt(n,zo),metrics:{segmentCount:xt.mergedSegments.length,speakerCount:xt.speakerCount}};gt(Oo,s,r),o.checkpoint("postprocess","complete");const Go=Dt(n,u);return o.checkpoint("pipeline","complete"),{durationSeconds:A.knownSampleCount/je,speakerCount:xt.speakerCount,segments:xt.mergedSegments,stages:s,totalElapsedMs:Go,memory:o.summary()}}finally{f===void 0?l?.dispose?.():f.dispose()}}function pi(a,e){const t=e();let r;try{r=a.next()}catch(s){r=Promise.reject(s)}return{outcome:r.then(s=>({ok:!0,result:s,completedAtMs:e()}),s=>({ok:!1,error:s,completedAtMs:e()})),startedAtMs:t}}function hd(a,e,t,r,n,s){const i=s();let o;try{o=a.run(e,r)}catch(c){o=Promise.reject(c)}return{outcome:o.then(c=>({ok:!0,output:c,completedAtMs:s()}),c=>({ok:!1,error:c,completedAtMs:s()})),batchStart:t,actualBatchSize:r,featureSlot:n,startedAtMs:i}}async function dd(a,e,t,r,n,s){const i=await a.outcome;try{if(!i.ok)throw i.error;const o=a.actualBatchSize*e.embeddingDim;if(i.output.length<o)throw new Error(`CAM++ produced ${i.output.length} values; expected at least ${o}`);const u=i.output.subarray(0,o),c=t===void 0?{batchStart:a.batchStart,values:u.slice()}:void 0;t?.set(u,a.batchStart*e.embeddingDim),s?.appendEmbeddings?.(u,a.batchStart,a.actualBatchSize),le(r);const l=Math.max(a.startedAtMs,n??a.startedAtMs);return{attributedElapsedMs:Math.max(0,i.completedAtMs-l),coveredUntilMs:Math.max(n??a.startedAtMs,i.completedAtMs),...c===void 0?{}:{chunk:c}}}catch(o){at("embedding",o,r)}}function pd(a){const e=a.maxInFlightRuns??1;if(!Number.isSafeInteger(e)||e<=0)throw new RangeError("CAM++ maxInFlightRuns must be a positive safe integer");return Math.min(2,e)}function gd(a,e,t){const r=a.chunkSamples/je;if(t.vadChunkSeconds!==r)throw new RangeError(`The loaded VAD graph requires ${r}-second chunks; received ${t.vadChunkSeconds}`);if(e.featureDim!==it)throw new Error(`The loaded CAM++ graph expects ${e.featureDim} features; Senko FBank emits ${it}`)}function md(a,e,t,r,n,s){if(a.length!==e*t)throw new Error("FBank matrix shape does not match its data length");const i=Math.min(e,s),u=Math.floor((e-i)/2)*t,c=n*s*t;r.set(a.subarray(u,u+i*t),c)}function gt(a,e,t){e.push(a),t.onStageCompleted?.(a)}function _d(a){const e=new Set;let t=0;for(const r of a)r<0?t+=1:e.add(r);return{clusterCount:e.size,noiseCount:t}}function Ad(a){let e=0;for(const t of a)e+=t.end-t.start;return e}function gi(a,e){if(!(a===void 0&&e===void 0))return(a??0)+(e??0)}function le(a){if(a?.aborted===!0)throw new za}function at(a,e,t){throw e instanceof za||t?.aborted===!0?new za:e instanceof rt?e:new rt(a,e)}function Dt(a,e){return Math.max(0,a()-e)}function wd(a){return a instanceof Error?a.message:String(a)}function bd(a,e){if(typeof a!="object"||a===null)return!1;const t=a;return t.requestId!==e?!1:t.type==="normalization-failed"?typeof t.message=="string":t.type==="normalized"&&t.audio instanceof File&&typeof t.outputByteLength=="number"&&Number.isSafeInteger(t.outputByteLength)&&t.outputByteLength>=0&&t.audio.size===t.outputByteLength}const To="senko-web-audio-normalization",yd=1440*60*1e3;async function vd(a,e,t,r,n){ya(r);try{return await Wa.open(a),ya(r),{audio:a,converted:!1,inputByteLength:a.size,outputByteLength:a.size,cleanup:async()=>{}}}catch(c){if(!(c instanceof F))throw c}ya(r),n?.();const s=`${Date.now()}-${crypto.randomUUID()}`,i=crypto.randomUUID(),o=new Worker(t.audioNormalizerWorker,{name:"senko-web-audio-normalizer",type:"module"});let u=!1;try{const c=await new Promise((l,f)=>{const d=m=>{u||(u=!0,r.removeEventListener("abort",p),o.removeEventListener("message",g),o.removeEventListener("error",h),m())},p=()=>{o.terminate(),d(()=>f(Do(r)))},h=m=>{d(()=>f(new Error(m.message||"The audio normalization worker crashed.")))},g=m=>{const _=m.data;bd(_,i)&&(_.type==="normalization-failed"?d(()=>f(new Error(_.message))):d(()=>l(_.audio)))};r.addEventListener("abort",p,{once:!0}),o.addEventListener("message",g),o.addEventListener("error",h);const A={type:"normalize",requestId:i,audio:a,fileName:e,ffmpegCoreScript:t.ffmpegCoreScript,ffmpegCoreWasm:t.ffmpegCoreWasm,scratchDirectory:s};o.postMessage(A),r.aborted&&p()});return o.terminate(),ya(r),{audio:c,converted:!0,inputByteLength:a.size,outputByteLength:c.size,cleanup:()=>mi(s)}}catch(c){throw o.terminate(),await mi(s,!0),c}}async function Ed(){try{const e=await(await navigator.storage.getDirectory()).getDirectoryHandle(To),t=e,r=Date.now()-yd;for await(const[n,s]of t.entries()){if(s.kind!=="directory")continue;const i=Number.parseInt(n.split("-",1)[0]??"",10);Number.isFinite(i)&&i<r&&await e.removeEntry(n,{recursive:!0}).catch(()=>{})}}catch(a){if(Kr(a))return;console.warn("[senko] Failed to remove stale audio scratch data",a)}}async function mi(a,e=!1){const t=[0,20,80];let r;for(const[n,s]of t.entries()){s>0&&await new Promise(i=>setTimeout(i,s));try{await(await(await navigator.storage.getDirectory()).getDirectoryHandle(To)).removeEntry(a,{recursive:!0});return}catch(i){r=i;const o=n===t.length-1;if(Kr(i)&&(!e||o))return;if(!Kr(i)&&!Pd(i))break}}console.warn("[senko] Failed to remove normalized audio scratch data",r)}function ya(a){if(a.aborted)throw Do(a)}function Do(a){return a.reason instanceof Error?a.reason:new DOMException("Pipeline cancelled","AbortError")}function Kr(a){return a instanceof DOMException&&a.name==="NotFoundError"}function Pd(a){return a instanceof DOMException&&(a.name==="InvalidStateError"||a.name==="NoModificationAllowedError")}const _i=0,kd=1,Bd=2,Ai=3,wi=4,Ro=8,Xr=Ro*Int32Array.BYTES_PER_ELEMENT,Sd=1,Cd=2,xd=4*1024*1024;function Md(a=xd){if(!Number.isSafeInteger(a)||a<4096||a>1<<30||(a&a-1)!==0)throw new RangeError("Byte ring capacity must be a power of two from 4 KiB to 1 GiB");return new SharedArrayBuffer(Xr+a)}function $d(a){const e=a.byteLength-Xr;if(e<=0||(e&e-1)!==0)throw new RangeError("Malformed shared byte ring");return{header:new Int32Array(a,0,Ro),data:new Uint8Array(a,Xr,e),mask:e-1}}class Ld{#e;#r;#a;#t=!1;constructor(e){const t=$d(e);this.#e=t.header,this.#r=t.data,this.#a=t.mask}async write(e,t){if(this.#t)throw new Error("The byte ring is already closed");const r=this.#a+1;let n=0;for(;n<e.byteLength;){t?.throwIfAborted();const s=Atomics.load(this.#e,wi),i=Atomics.load(this.#e,_i),o=Atomics.load(this.#e,kd),u=r-(i-o|0);if(u===0){await Td(this.#e,wi,s,t);continue}const c=Math.min(u,e.byteLength-n),l=i&this.#a,f=Math.min(c,r-l);this.#r.set(e.subarray(n,n+f),l),f<c&&this.#r.set(e.subarray(n+f,n+c),0),Atomics.store(this.#e,_i,i+c|0),this.#s(),n+=c}}end(){this.#n(Sd)}fail(){this.#n(Cd)}#n(e){this.#t||(this.#t=!0,Atomics.store(this.#e,Bd,e),this.#s())}#s(){Atomics.add(this.#e,Ai,1),Atomics.notify(this.#e,Ai)}}async function Td(a,e,t,r){const n=Atomics.waitAsync(a,e,t);if(!n.async)return;if(r===void 0){await n.value;return}r.throwIfAborted();const s=new AbortController;try{await Promise.race([n.value,new Promise((i,o)=>r.addEventListener("abort",()=>o(r.reason),{once:!0,signal:s.signal}))])}finally{s.abort()}}const Dd=32e4,Rd=128e4;class La extends Error{constructor(e,t){super(e,t),this.name="StreamDecodeError"}}class In{sampleRate=16e3;reusableReadBufferBytes=0;#e;#r;#a=[];#t=0;#n=0;#s=0;#i=!1;#o;#h;#d=!1;#m=0;#p=0;#_;#u;#c;#l;#g;constructor(e){this.#r=e}static async open(e){const t=new In(e.signal);try{return await t.#y(e),t}catch(r){throw t.dispose(),r}}get knownSampleCount(){return this.#i?this.#t:void 0}get estimatedSampleCount(){return this.#i?this.#t:this.#_}get peakBufferedBytes(){return this.#p*Int16Array.BYTES_PER_ELEMENT}get stats(){return{inputBytes:this.#m,decodedSamples:this.#t,peakBufferedSamples:this.#p}}async readSamplesInto(e,t,r,n){if(e<this.#n)throw new RangeError(`Streamed PCM before sample ${this.#n} was already released (requested ${e})`);const s=await this.clipEnd(e+n),i=Math.max(0,s-e);let o=0;for(const u of this.#a){if(o===i)break;const c=u.start+u.samples.length,l=e+o;if(c<=l)continue;const f=l-u.start,d=Math.min(i-o,u.samples.length-f),p=u.samples,h=r+o;for(let g=0;g<d;g+=1)t[h+g]=p[f+g]/32768;o+=d}if(o!==i)throw new Error(`Streamed PCM read ${o}/${i} samples`);return i}async clipEnd(e){for(e>this.#s&&(this.#s=e);this.#t<e&&!this.#i;)await this.#A();return this.#w(),Math.min(e,this.#t)}release(e){if(e<=this.#n)return;this.#n=e;let t=0;for(;t<this.#a.length&&this.#a[t].start+this.#a[t].samples.length<=e;)t+=1;t>0&&this.#a.splice(0,t)}dispose(){this.#f(new DOMException("Streaming input disposed","AbortError")),this.#a.length=0}async#y(e){this.#r.throwIfAborted();const t=Md(),r=new Worker(e.decoderWorkerUrl,{name:"senko-web-stream-decoder",type:"module"});this.#e=r;const n=new Promise((i,o)=>{this.#c=i,this.#l=o});r.addEventListener("message",i=>this.#v(i.data)),r.addEventListener("error",i=>{this.#f(new La(i.message||"The streaming decoder crashed."))}),this.#r.addEventListener("abort",()=>this.#f(new DOMException("Pipeline cancelled","AbortError")),{once:!0}),this.#E(e.stream,new Ld(t));const s={type:"start-stream-decode",ring:t,fileName:e.fileName,ffmpegCoreScript:e.ffmpegCoreScript,ffmpegCoreWasm:e.ffmpegCoreWasm};r.postMessage(s),await n}#v(e){if(e.type==="failed"){this.#f(this.#b(e.message,e.inputFailed));return}const t=this.#c;if(this.#c=void 0,this.#l=void 0,e.type==="ready")this.#_=e.estimatedSampleCount??void 0;else if(e.type==="pcm"){if(e.samples.length>0&&(this.#a.push({start:this.#t,samples:e.samples}),this.#t+=e.samples.length),e.done&&this.#d){this.#f(this.#b("The audio byte stream failed.",!0));return}e.done&&(this.#i=!0,this.#e?.terminate(),this.#e=void 0),this.#p=Math.max(this.#p,this.#t-(this.#a[0]?.start??this.#t))}t?.()}#A(){if(this.#o!==void 0)return Promise.reject(this.#o);if(this.#u!==void 0)return this.#u;const e=this.#e;if(e===void 0||this.#i)return Promise.resolve();const t=new Promise((r,n)=>{this.#c=r,this.#l=n}).finally(()=>{this.#u===t&&(this.#u=void 0)});return this.#u=t,e.postMessage({type:"pull",maxSamples:Dd}),t}#w(){this.#i||this.#o!==void 0||this.#u!==void 0||this.#t>=this.#s+Rd||this.#A().then(()=>this.#w(),()=>{})}async#E(e,t){let r;try{r=e.getReader()}catch(n){this.#d=!0,this.#h=n,t.fail();return}this.#g=r;try{for(;;){const{value:n,done:s}=await r.read();if(s)break;const i=Id(n);this.#m+=i.byteLength,await t.write(i,this.#r)}this.#g=void 0,t.end()}catch(n){this.#r.aborted||(this.#d=!0,this.#h=n),t.fail(),r.cancel(n).catch(()=>{})}}#b(e,t){if((t||this.#d)&&this.#h!==void 0){const r=this.#h;return new La(`Audio stream failed: ${r instanceof Error?r.message:String(r)}`,{cause:r})}return new La(e)}#f(e){if(this.#o!==void 0)return;this.#o=e;const t=this.#l;this.#c=void 0,this.#l=void 0,this.#e?.terminate(),this.#e=void 0,this.#g?.cancel(e).catch(()=>{}),t?.(e)}}function Id(a){if(a instanceof Uint8Array)return a;if(a instanceof ArrayBuffer)return new Uint8Array(a);if(ArrayBuffer.isView(a))return new Uint8Array(a.buffer,a.byteOffset,a.byteLength);throw new TypeError("Audio streams must yield Uint8Array or ArrayBuffer chunks")}async function Ud(a,e){let t;const r=Promise.resolve().then(e).then(async i=>(t=i,await i.warmup(),i)),[n,s]=await Promise.allSettled([Promise.resolve().then(a),r]);if(n.status==="rejected"||s.status==="rejected")throw await Nd(n.status==="fulfilled"?n.value:void 0),Fd(s.status==="fulfilled"?s.value:t),n.status==="rejected"?n.reason:s.status==="rejected"?s.reason:new Error("Worker resource loading failed");return{models:n.value,clustering:s.value}}async function Nd(a){a!==void 0&&await Promise.allSettled([a.release()])}function Fd(a){try{a?.dispose()}catch{}}const jt=self;let Yt=!1,va=!1,se,mt,Ke,ta,Le,De;function ie(a){jt.postMessage(a)}function kt(a,e,t,r){ie({type:"pipeline-failed",requestId:a,code:e,message:t})}async function zd(a){if(va||Yt||De!==void 0){kt(a.requestId,"INVALID_REQUEST",va?"Worker initialization is already in progress.":"Worker initialization has already completed.");return}const e=a.manifest.modelManifest;va=!0;try{await Ed();const t=new URL(e.url,jt.location.href).toString(),r=a.options.backend,n=jt.navigator.gpu,s=r!=="wasm"&&n!==void 0&&await Od(n,r==="webgpu");if(r==="webgpu"&&!s){kt(a.requestId,"UNSUPPORTED_RUNTIME","No usable WebGPU adapter is available in this worker.");return}const i={manifestIntegrity:{byteLength:e.byteLength,sha256:e.sha256},warmupRuns:1,onProgress:({message:c})=>{console.info(`[senko] ${c}`),ie({type:"initialization-progress",requestId:a.requestId,message:c})}};mt=void 0;const u=await Ud(async()=>{let c=s?{precision:a.options.precision,subgroups:!0}:void 0;for(;c!==void 0;)try{return await st.load(t,n,{...i,...c})}catch(l){if(Gd(l))throw l;const f=l instanceof Error?l.message:String(l);if(c=l instanceof Mn?Fl(l,a.options.precision):void 0,c===void 0&&r!=="auto")throw l;mt=mt===void 0?f:`${mt}; ${f}`,i.onProgress({message:c===void 0?`WebGPU inference is unusable here (${f}); using the CPU instead`:`${f}; retrying with ${c.precision}${c.subgroups?"":" and no subgroup kernels"}`})}return await Na.load(t,{wasmUrl:a.manifest.runtimeAssets.nnWasm,workerUrl:a.manifest.runtimeAssets.nnWorker},i)},()=>Tn.create({wasmUrl:a.manifest.runtimeAssets.clusteringWasm,layout:{wasmUrl:a.manifest.runtimeAssets.threadedLayoutWasm,workerUrl:a.manifest.runtimeAssets.threadedLayoutWorker},exactKnnWorkerUrl:a.manifest.runtimeAssets.exactKnnWorker}));se=u.models,Ke=u.clustering,ta=a.options,Le=a.manifest.runtimeAssets,Yt=!0,se instanceof st&&Wd(se)}catch(t){const r=se;se=void 0,ta=void 0,Le=void 0,Yt=!1,Ke?.dispose(),Ke=void 0,r!==void 0&&await Promise.allSettled([r.release()]),kt(a.requestId,"ASSET_LOAD_FAILED",t instanceof Error?t.message:"Failed to initialize the models.");return}finally{va=!1}ie({type:"initialized",requestId:a.requestId,runtime:{crossOriginIsolated:jt.crossOriginIsolated,sharedArrayBuffer:typeof SharedArrayBuffer<"u",webgpu:se instanceof st,backend:se instanceof st?"webgpu":"wasm",modelPrecision:se.precision,...mt===void 0?{}:{fallbackReason:mt}}})}async function Od(a,e){try{const t=await a.requestAdapter({powerPreference:"high-performance"});return t!==null&&(e||t.info.isFallbackAdapter!==!0)}catch{return!1}}function Gd(a){return a instanceof ut||a instanceof uo||a instanceof DOMException&&a.name==="AbortError"}function Wd(a){const e=[["VAD",a.vadDevice],["CAM++",a.embeddingDevice]];for(const[t,r]of e)r.lost.then(n=>qd(a,t,n)).catch(n=>{console.error(`[senko] Failed to clean up after ${t} device loss: ${n instanceof Error?n.message:String(n)}`)})}async function qd(a,e,t){if(se!==a)return;console.error(`[senko] ${e} WebGPU device lost: ${t.reason}: ${t.message}`),Yt=!1,se=void 0,ta=void 0,Le=void 0,De?.controller.abort();const r=Ke;Ke=void 0;try{r?.dispose()}finally{await Promise.allSettled([a.release()])}}async function Qd(a){if(!Yt||se===void 0||Ke===void 0||ta===void 0||Le===void 0){kt(a.requestId,"NOT_INITIALIZED","Initialize the worker first.");return}if(De!==void 0){kt(a.requestId,"INVALID_REQUEST",`Pipeline request ${De.requestId} is already running.`);return}const e=new AbortController;De={requestId:a.requestId,controller:e},Ke.resetTransientMemoryStats();const t=a.audio;ie({type:"pipeline-started",requestId:a.requestId,fileName:a.fileName,byteLength:t instanceof Blob?t.size:0});let r,n,s;try{const i=performance.now();let o;const u=d=>{o=d,ie({type:"stage-completed",requestId:a.requestId,result:d})};let c;if(t instanceof ReadableStream){ie({type:"stage-started",requestId:a.requestId,stage:"normalization"});try{n=await In.open({stream:t,fileName:a.fileName,decoderWorkerUrl:Le.streamDecoderWorker,ffmpegCoreScript:Le.ffmpegCoreScript,ffmpegCoreWasm:Le.ffmpegCoreWasm,signal:e.signal})}catch(d){throw kr(d,e.signal)?d:new rt("normalization",d)}c=n}else{try{r=await vd(t,a.fileName,Le,e.signal,()=>{ie({type:"stage-started",requestId:a.requestId,stage:"normalization"})})}catch(d){throw kr(d,e.signal)?d:new rt("normalization",d)}u({stage:"normalization",elapsedMs:performance.now()-i,metrics:{converted:r.converted,inputByteLength:r.inputByteLength,outputByteLength:r.outputByteLength}}),c=r.audio}const l=n;let f;try{f=await fd(c,se,ta,{signal:e.signal,fbankWasmUrl:Le.fbankWasm,nativeUmapClustering:Ke,onStageStarted:d=>{ie({type:"stage-started",requestId:a.requestId,...d})},onStageCompleted:d=>{ie({type:"stage-completed",requestId:a.requestId,result:d})},onAudioProgress:({processedSamples:d,estimatedSamples:p})=>{ie({type:"audio-progress",requestId:a.requestId,processedSeconds:d/16e3,...p===void 0?{}:{totalSeconds:p/16e3}})},...l===void 0?{}:{onInputComplete:d=>{u({stage:"normalization",elapsedMs:performance.now()-i,metrics:{converted:!0,inputByteLength:l.stats.inputBytes,outputByteLength:d*Int16Array.BYTES_PER_ELEMENT}})}}})}catch(d){const p=d instanceof rt?d.cause:d;throw p instanceof La&&!e.signal.aborted?new rt("normalization",p):d}if(n?.dispose(),n=void 0,await r?.cleanup(),r=void 0,o===void 0)throw new Error("Audio normalization did not complete");s={type:"pipeline-completed",requestId:a.requestId,result:{...f,stages:[o,...f.stages]}}}catch(i){i instanceof za||kr(i,e.signal)?s={type:"pipeline-cancelled",requestId:a.requestId}:s={type:"pipeline-failed",requestId:a.requestId,code:"PIPELINE_FAILED",message:i instanceof Error?i.message:"Browser pipeline failed.",...i instanceof rt?{stage:i.stage}:{}}}finally{n?.dispose(),await r?.cleanup(),De?.requestId===a.requestId&&(De=void 0)}ie(s)}function kr(a,e){return e.aborted||a instanceof DOMException&&a.name==="AbortError"}function Hd(a){De?.requestId===a.targetRequestId?De.controller.abort():ie({type:"pipeline-cancelled",requestId:a.targetRequestId})}jt.addEventListener("message",a=>{if(!Jo(a.data)){kt("unknown","INVALID_REQUEST","Malformed worker request.");return}switch(a.data.type){case"initialize":zd(a.data);break;case"diarize":Qd(a.data);break;case"cancel":Hd(a.data);break}});
