import asyncio, os, tempfile, sys
win = """
import os,socket,sys,threading,msvcrt
for i in [0,1]: msvcrt.setmode(i,os.O_BINARY)
s=socket.create_connection(('127.0.0.1',27015))
def up():
 while data:=os.read(0,32768): s.sendall(data)
 s.shutdown(socket.SHUT_WR)
threading.Thread(target=up,daemon=True).start()
while data:=s.recv(32768):
 sys.stdout.buffer.write(data)
 sys.stdout.buffer.flush()
"""
async def relay(client,writer):
 proc=await asyncio.create_subprocess_exec('/mnt/c/Python313/python.exe','-I','-u','-c',win,stdin=-1,stdout=-1,stderr=-3)
 async def pipe(src,dst):
  while data:=await src.read(65536):
   dst.write(data)
   await dst.drain()
 tasks=[asyncio.create_task(pipe(client,proc.stdin)),asyncio.create_task(pipe(proc.stdout,writer))]
 try:
  await asyncio.wait(tasks,return_when=asyncio.FIRST_COMPLETED)
 finally:
  for t in tasks: t.cancel()
  writer.close()
  proc.stdin.close()
  if proc.returncode is None:
   try:proc.terminate()
   except ProcessLookupError:pass
  await proc.wait()
async def main(path):
 server=await asyncio.start_unix_server(relay,path=path)
 os.environ['USBMUXD_SOCKET_ADDRESS']='UNIX:'+path
 async with server:
  p=await asyncio.create_subprocess_exec(*sys.argv[1:])
  return await p.wait()
with tempfile.TemporaryDirectory() as tmp:
 sys.exit(asyncio.run(main(tmp+'/mux')))
