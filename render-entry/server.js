const http=require('http');
const port=process.env.PORT||3000;
http.createServer((req,res)=>{
  if(req.url==='/health'){res.writeHead(200,{'Content-Type':'text/plain'});return res.end('ok');}
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
  res.end('<!doctype html><title>TapCrate</title><h1>TapCrate game box entry</h1><p><a href="https://tapcrateplays.pages.dev">https://tapcrateplays.pages.dev</a></p><p><a href="/health">/health</a></p>');
}).listen(port,()=>console.log('listening '+port));
