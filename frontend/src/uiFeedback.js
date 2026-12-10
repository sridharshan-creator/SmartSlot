// A single app-wide dialog host and transient feedback channel.
let handler = null;
export function attachConfirmation(fn) {
  handler=fn;
  return ()=>{if(handler===fn)handler=null};
}
export function confirmAction(message,options={}) {
  return handler ? handler({message,...options}) : Promise.resolve(false);
}
export function toast(message,type="success") {
  if(typeof message==="string"&&message.trim())window.dispatchEvent(new CustomEvent("smartslot-toast",{detail:{message,type}}));
}
