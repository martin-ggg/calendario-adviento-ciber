/**
 * Código que se inyecta al principio de cada página del muro (dentro del iframe con sandbox).
 * Simula document.cookie y convierte cualquier intento de sacar datos (fetch, imágenes,
 * sendBeacon…) en un mensaje al laboratorio. La CSP de la página bloquea además cualquier
 * conexión real: nada sale a Internet.
 */
export function prelude(who: 'admin' | 'tu', cookie: string) {
  return `(function(){
  var send=function(t,d){try{parent.postMessage({lab:'xss',who:${JSON.stringify(who)},t:t,d:String(d).slice(0,600)},'*')}catch(e){}};
  var C=${JSON.stringify(cookie)};
  Object.defineProperty(document,'cookie',{get:function(){send('cookie','');return C},set:function(){},configurable:true});
  window.alert=function(m){send('alert',m)};
  window.confirm=window.prompt=function(m){send('alert',m);return null};
  window.fetch=function(u){send('request',(u&&u.url)||u);return Promise.reject(new TypeError('Bloqueado por el laboratorio'))};
  XMLHttpRequest.prototype.open=function(m,u){send('request',u)};
  XMLHttpRequest.prototype.send=function(){};
  navigator.sendBeacon=function(u){send('request',u);return true};
  window.open=function(u){send('request',u);return null};
  var d=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
  Object.defineProperty(HTMLImageElement.prototype,'src',{configurable:true,get:function(){return d.get.call(this)},set:function(v){if(/^\\s*(https?:)?\\/\\//i.test(v))send('request',v);d.set.call(this,v)}});
  window.addEventListener('error',function(e){if(e.message)send('jserror',e.message)});
  window.addEventListener('beforeunload',function(){send('nav','')});
})();`;
}

