const STORAGE_KEY = "findit_school_items_v1";
const $ = (s) => document.querySelector(s);
const today = () => new Date().toISOString().slice(0,10);
let items = loadItems();
function loadItems(){try{return JSON.parse(localStorage.getItem(STORAGE_KEY))||[]}catch{return []}}
function save(){localStorage.setItem(STORAGE_KEY,JSON.stringify(items));render()}
function esc(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function formatDate(d){if(!d)return "날짜 미상";return d.replaceAll("-",". ")}
function toast(msg){const t=$("#toast");t.textContent=msg;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),2400)}
function iconFor(cat){return {"전자기기":"🎧","의류":"🧥","필기구":"✏️","가방·지갑":"🎒","도서":"📚","기타":"📦"}[cat]||"📦"}
function render(){
  const q=$("#searchInput").value.trim().toLowerCase(), type=$("#typeFilter").value, cat=$("#categoryFilter").value, status=$("#statusFilter").value;
  const filtered=items.filter(x=>(type==="all"||x.type===type)&&(cat==="all"||x.category===cat)&&(status==="all"||(status==="active"&&!x.returned)||(status==="returned"&&x.returned))&&[x.name,x.place,x.description,x.category].join(" ").toLowerCase().includes(q));
  $("#itemGrid").innerHTML=filtered.map(x=>`<article class="item-card" data-id="${x.id}" tabindex="0" role="button" aria-label="${esc(x.name)} 상세 보기">
    <div class="item-photo">${x.photo?`<img src="${x.photo}" alt="${esc(x.name)}">`:`<span class="photo-placeholder">${iconFor(x.category)}</span>`}</div>
    <div class="item-info"><div class="item-top"><span class="pill ${x.type==="lost"?"lost":""}">${x.type==="found"?"습득물":"분실 신고"}</span>${x.returned?'<span class="pill returned">반환 완료</span>':""}</div>
    <h3>${esc(x.name)}</h3><p>📍 ${esc(x.place)} · ${esc(x.category)}</p><div class="item-date">${formatDate(x.date)}</div></div></article>`).join("");
  $("#emptyState").hidden=filtered.length!==0;$("#resultCount").textContent=`${filtered.length}개의 게시물`;
  $("#totalCount").textContent=items.length;$("#foundCount").textContent=items.filter(x=>x.type==="found"&&!x.returned).length;$("#lostCount").textContent=items.filter(x=>x.type==="lost"&&!x.returned).length;$("#returnedCount").textContent=items.filter(x=>x.returned).length;
  $("#adminList").innerHTML=items.length?items.slice().reverse().map(x=>`<div class="admin-row"><span class="admin-name">${esc(x.name)}<br><small>${x.type==="found"?"습득물":"분실 신고"} · ${esc(x.place)}</small></span><button data-admin-toggle="${x.id}">${x.returned?"진행 중으로":"반환 완료"}</button><button data-admin-delete="${x.id}">삭제</button></div>`).join(""):'<p class="muted">등록된 게시물이 없습니다.</p>';
}
function readPhoto(file){return new Promise((resolve,reject)=>{if(!file){resolve("");return}if(file.size>3*1024*1024){reject(new Error("사진은 3MB 이하만 등록할 수 있습니다."));return}if(!file.type.startsWith("image/")){reject(new Error("이미지 파일만 등록할 수 있습니다."));return}const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error("사진을 읽지 못했습니다."));reader.readAsDataURL(file)})}
async function submitForm(form,type){const data=new FormData(form);try{const photo=await readPhoto(data.get("photo"));const item={id:crypto.randomUUID?crypto.randomUUID():String(Date.now()),type,name:data.get("name").trim(),category:data.get("category"),date:data.get("date"),place:data.get("place").trim(),description:data.get("description").trim(),photo,returned:false,createdAt:new Date().toISOString()};items.unshift(item);save();form.reset();form.querySelector('[name="date"]').value=today();toast(type==="lost"?"분실 신고가 등록되었습니다.":"습득물이 등록되었습니다.");location.hash="#items"}catch(e){toast(e.message)}}
$("#lostForm").addEventListener("submit",e=>{e.preventDefault();submitForm(e.currentTarget,"lost")});
$("#foundForm").addEventListener("submit",e=>{e.preventDefault();submitForm(e.currentTarget,"found")});
["searchInput","typeFilter","categoryFilter","statusFilter"].forEach(id=>$("#"+id).addEventListener("input",render));
document.addEventListener("click",e=>{
 const card=e.target.closest(".item-card");if(card){const x=items.find(i=>i.id===card.dataset.id);if(x)showDetail(x)}
 if(e.target.matches("[data-close]"))e.target.closest("dialog").close();
 const toggle=e.target.closest("[data-admin-toggle]");if(toggle){const x=items.find(i=>i.id===toggle.dataset.adminToggle);if(x){x.returned=!x.returned;save();toast("게시물 상태를 변경했습니다.")}}
 const del=e.target.closest("[data-admin-delete]");if(del&&confirm("이 게시물을 삭제할까요?")){items=items.filter(i=>i.id!==del.dataset.adminDelete);save();toast("게시물을 삭제했습니다.")}
});
document.addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&e.target.classList.contains("item-card")){e.preventDefault();e.target.click()}});
function showDetail(x){$("#detailContent").innerHTML=`${x.photo?`<img class="detail-photo" src="${x.photo}" alt="${esc(x.name)}">`:`<div class="detail-placeholder">${iconFor(x.category)}</div>`}<div class="detail-body"><span class="pill ${x.type==="lost"?"lost":""}">${x.type==="found"?"습득물":"분실 신고"}</span> ${x.returned?'<span class="pill returned">반환 완료</span>':""}<h2>${esc(x.name)}</h2><p>${esc(x.description)||"추가 설명이 없습니다."}</p><div class="detail-meta"><div><span>카테고리</span><b>${esc(x.category)}</b></div><div><span>${x.type==="found"?"발견 날짜":"분실 날짜"}</span><b>${formatDate(x.date)}</b></div><div><span>장소</span><b>${esc(x.place)}</b></div><div><span>게시물 유형</span><b>${x.type==="found"?"습득물":"분실 신고"}</b></div></div><p>물건의 주인이라고 생각되면 담당 선생님 또는 학교 지정 분실물 보관 장소에 문의해 주세요. 게시물에 개인정보를 남기지 마세요.</p></div>`;$("#detailDialog").showModal()}
$("#adminOpen").addEventListener("click",()=>{$("#adminLogin").hidden=false;$("#adminPanel").hidden=true;$("#adminDialog").showModal()});
$("#adminLoginForm").addEventListener("submit",e=>{e.preventDefault();if(new FormData(e.currentTarget).get("pin")==="1234"){$("#adminLogin").hidden=true;$("#adminPanel").hidden=false;render()}else toast("PIN이 올바르지 않습니다.")});
$("#exportBtn").addEventListener("click",()=>{const blob=new Blob([JSON.stringify(items,null,2)],{type:"application/json"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="findit-items.json";a.click();URL.revokeObjectURL(a.href)});
$("#clearDemoBtn").addEventListener("click",()=>{if(confirm("모든 게시물을 영구 삭제할까요?")){items=[];save();toast("모든 시제품 데이터를 삭제했습니다.")}});
document.querySelectorAll('input[type="date"]').forEach(i=>{i.max=today();i.value=today()});
render();
