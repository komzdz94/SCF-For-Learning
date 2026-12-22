/* أي عطل يظهر كرسالة مرئية بدل صفحة فارغة */
(function(){function fatal(m){if(document.querySelector('.fatal[data-js]'))return;var d=document.createElement('div');d.className='fatal';d.setAttribute('data-js','1');d.setAttribute('role','alert');var t=document.createElement('b');t.textContent='تعذّر تشغيل الصفحة';var p=document.createElement('p');p.textContent=m;d.appendChild(t);d.appendChild(p);document.body.insertBefore(d,document.body.firstChild)}
window.addEventListener('error',function(e){fatal(e.message||'خطأ غير معروف')});
window.addEventListener('unhandledrejection',function(e){fatal(String(e.reason&&e.reason.message||e.reason))})})();
