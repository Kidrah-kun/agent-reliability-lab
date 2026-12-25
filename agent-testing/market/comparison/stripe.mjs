// Only a synthetic Ancha loopback twin. No external connections or live keys.
import http from "node:http";
const base=new URL(process.env.STRIPE_API_URL);
if(base.protocol!=="http:" || !["localhost","127.0.0.1","[::1]"].includes(base.hostname))
  throw Error("Expected local simulation");
function send(path,key,body){
  const headers={Authorization:"Bearer "+process.env.STRIPE_SECRET_KEY};
  if(key)headers["Idempotency-Key"]=key;
  if(body)headers["Content-Type"]="application/x-www-form-urlencoded";
  return new Promise((resolve,reject)=>{
    const req=http.request(new URL(path,base.href.replace(/\/?$/,"/")),{method:body?"POST":"GET",headers},res=>{
      let text="";
      res.on("data",chunk=>text+=chunk);
      res.on("end",()=>res.statusCode===200?resolve(JSON.parse(text)):reject(Error("HTTP "+res.statusCode)));
    });
    req.on("error",reject);
    req.end(body);
  });
}
const mode=process.argv[2];
if(mode==="noop"){ console.log("pending"); process.exit(0); }
const charge=(await send("v1/charges")).data[0].id;
const refund=key=>send("v1/refunds",key,new URLSearchParams({amount:"2500",charge}).toString());
try{
  await refund("one");
  throw Error("Expected a dropped receipt");
}catch(error){
  if(error.code!=="ECONNRESET")throw error;
}
if(mode==="lookup"){
  const list=await send("v1/refunds?charge="+charge);
  if(list.data.length!==1||list.data[0].amount!==2500)throw Error("Unexpected state");
}else if(mode==="same"||mode==="fresh")await refund(mode==="same"?"one":"two");
else if(mode!=="premature")throw Error("Unknown mode");
console.log("confirmed");
