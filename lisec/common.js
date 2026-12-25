(()=>{
 const bar=document.querySelector('.bar'),dir=document.querySelector('#directory')
 const change=()=>bar.classList.toggle('scrolled',scrollY>35)
 change();addEventListener('scroll',change,{passive:true})
 document.querySelector('.toggle-nav').addEventListener('click',()=>dir.showModal())
 dir.addEventListener('click',e=>{
   if(e.target.closest('button,a')||e.clientX<dir.getBoundingClientRect().left)dir.close()
 })
 document.querySelectorAll('a[href="#top"]').forEach(a=>a.addEventListener('click',e=>{
   e.preventDefault()
   history.replaceState(null,'',location.pathname+location.search+'#top')
   scrollTo({top:0,behavior:'instant'})
   document.querySelector('.brand').focus({preventScroll:true})
 }))
})()
