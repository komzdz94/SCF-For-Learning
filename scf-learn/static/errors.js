(function(){
  function fatal(message){
    if(document.querySelector('.fatal[data-js]'))return;
    const box=document.createElement('div');
    box.className='fatal';
    box.dataset.js='1';
    box.setAttribute('role','alert');
    const title=document.createElement('b'),description=document.createElement('p');
    title.textContent='تعذّر إكمال العملية';
    description.textContent=message;
    const retry=document.createElement('button'),dismiss=document.createElement('button');
    retry.className=dismiss.className='chip';
    retry.textContent='إعادة تحميل الصفحة';
    retry.onclick=()=>location.reload();
    dismiss.textContent='إغلاق';
    dismiss.onclick=()=>box.remove();
    box.append(title,description,retry,dismiss);
    document.body.prepend(box);
  }
  window.addEventListener('error',e=>{
    if(e.target instanceof HTMLScriptElement)fatal('تعذّر تحميل أحد ملفات التطبيق. تحقّق من الاتصال وأعد المحاولة.');
    else if(e.message)fatal(e.message);
  },true);
  window.addEventListener('unhandledrejection',e=>fatal(String(e.reason?.message||e.reason)));
})();
