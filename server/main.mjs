import { createServer } from 'node:http'
import { readFileSync, readdirSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { WebSocketServer } from 'ws'
import { Rooms } from './rooms.mjs'

const types={
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff','.txt':'text/plain'
}
const base='/mathball/'
const noCache={'Cache-Control':'no-store'}
const referrer={'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}
const policy="default-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'self'; base-uri 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:"

function loadFiles(root,origin) {
  const files=new Map()
  const csp=origin?policy.replace("connect-src 'self'", "connect-src 'self' "+origin.replace(/^http/,'ws')):policy
  for (const dir of ['', 'assets/']) {
    for(const file of readdirSync(join(root,dir),{withFileTypes:true})) {
      const content=types[extname(file.name)]
      if(!file.isFile() || !content)continue
      const data=readFileSync(join(root,dir,file.name))
      const url=base+dir+(file.name==='index.html'?'':file.name)
      files.set(url,{data,headers:{...referrer,'Content-Type':content,'Content-Length':data.length,
        'Cache-Control':dir?'public, max-age=31536000, immutable':'no-cache',
        'Content-Security-Policy':csp}})
    }
  }
  return files
}

export function createMathball({root='dist',origin,countdown}={}) {
  const files=root?loadFiles(root,origin):new Map()
  const rooms=new Rooms({countdown})
  const server=createServer((req,res)=>{
    const path=req.url.split('?')[0]
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return}
    if(path===base+'ready'){
      res.writeHead(200,{...noCache,'Content-Type':'text/plain'}).end('Mathball')
      return
    }
    if(path==='/mathball' || path==='/'){
      res.writeHead(308,{Location:base+req.url.slice(path.length)}).end()
      return
    }
    const file=files.get(path)
    if(!file){res.writeHead(404).end();return}
    res.writeHead(200,file.headers).end(req.method==='HEAD'?undefined:file.data)
  })
  const wss=new WebSocketServer({noServer:true,perMessageDeflate:false,maxPayload:2048})
  const attempts=new Map()
  server.on('upgrade',(req,socket,head)=>{
    const now=Date.now()
    const expected=origin||'http://'+req.headers.host
    const address=origin?req.headers['x-real-ip']||req.socket.remoteAddress:req.socket.remoteAddress
    let rate=attempts.get(address)
    if(!rate || now>=rate.end){
      rate={count:0,end:now+60000}
      attempts.set(address,rate)
    }
    if(req.url!==base+'ws'||req.headers.origin!==expected||wss.clients.size>=128||++rate.count>180){
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
      return
    }
    wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws))
  })
  wss.on('connection',ws=>{
    ws.alive=true
    ws.connectedAt=Date.now()
    let windowStart=performance.now(),count=0,controlCount=0
    ws.on('pong',()=>{ws.alive=true})
    ws.on('error',()=>ws.terminate())
    ws.on('close',()=>rooms.disconnect(ws))
    ws.on('message',(buffer,binary)=>{
      const now=performance.now()
      if(now-windowStart>=1000){windowStart=now;count=controlCount=0}
      if(binary||++count>100){ws.close(1008);return}
      let packet
      try{packet=JSON.parse(buffer.toString())}catch{ws.close(1007);return}
      if(packet?.type!=='input' && ++controlCount>16){ws.close(1008);return}
      rooms.receive(ws,packet,now)
    })
  })
  const update=setInterval(()=>rooms.tick(),1000/60)
  const ping=setInterval(()=>{
    for(const [ip,rate] of attempts)if(rate.end<Date.now())attempts.delete(ip)
    for (const ws of wss.clients) {
      if((!ws.seat&&Date.now()-ws.connectedAt>7000)||!ws.alive){ws.terminate();continue}
      if(ws.seat && !ws.seat.room.game)ws.send('{"type":"keepalive"}')
      ws.alive=false
      ws.ping()
    }
  },12000)
  const close=()=>{
    clearInterval(update)
    clearInterval(ping)
    for(const ws of wss.clients)ws.terminate()
    wss.close()
    server.close()
  }
  return {server,close,rooms}
}

if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const {server,close}=createMathball({origin:process.env.ORIGIN})
  const port=Number(process.env.PORT||4180)
  server.listen(port,process.env.HOST||'127.0.0.1',()=>console.log('Mathball '+base+' on '+port))
  process.once('SIGTERM',close)
  process.once('SIGINT',close)
}
