import {parentPort} from 'node:worker_threads';
// Bridge only the browser worker message API for a real isolated Node thread.
globalThis.self={postMessage:data=>parentPort.postMessage(data)};
await import('./zone-worker111.mjs');
parentPort.on('message',data=>self.onmessage({data}));
