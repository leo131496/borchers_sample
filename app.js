/* Standalone demonstration. All records and identities are fictional and stay in this browser. */
(function () {
  'use strict';
  const M = window.SampleDemo;
  const KEY = 'sample-application-demo-v1';
  let state;
  try { state = JSON.parse(localStorage.getItem(KEY)); } catch (_) {}
  if (!state || state.version !== 1 || !Array.isArray(state.applications)) state = M.seed();
  state=M.migrate(state);
  const ui = {org:'borchers',query:'',filter:'all',page:1,selected:new Set(),cart:{},category:'全部样品',warehouse:'all',draft:{member_name:'林晓',member_mobile:'13800000000',company:'澄川新材料（演示）',apply_user_name:'林晓',province:'上海市',city:'浦东新区',address:'示例路 100 号研发中心',staff_code:'BYG03',dealer_code:'DL001',project_source:'客户新项目',industry:'能源',fabric_color:'藏蓝'},importSource:3,importSession:null,pageSize:20,advanced:{},allocationGroup:1,logStock:'all',logStart:'',logEnd:'',importFilters:{},importPage:1,importPageSize:20,productCategory:''};
  const LOGIN_KEY=KEY+'-import-logins';
  let importLogins={};try{importLogins=JSON.parse(localStorage.getItem(LOGIN_KEY))||{};}catch(_){}
  function restoreImportLogin(){const login=importLogins[ui.importSource];ui.importSession=login&&login.expires>Date.now()?login:null;}
  restoreImportLogin();
  let lastFocus, toastTimer, searchTimer, validationTimer;
  function scheduleImportValidation(){
    clearTimeout(validationTimer);if(!state.applications.some(a=>a.status===4))return;
    validationTimer=setTimeout(()=>{const records=M.validatePendingImports(state);save();render();if((route()[1]==='import'||isImportPortal())&&records.length){const failed=records.filter(a=>a.status===5),missing=failed.filter(a=>a.fieldErrors.remark);toast('校验完成：'+records.filter(a=>a.status===1).length+' 条导入成功，'+failed.length+' 条未通过'+(missing.length?'；其中 '+missing.length+' 条请补录备注后重新提交':''),!!failed.length);}},350);
  }
  const $ = sel => document.querySelector(sel);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const data = list => list.filter(v=>v.org === ui.org);
  const product = id => M.get(state.products,id) || {name:'待匹配样品',category:'待校验',spec:'—',tone:'sand'};
  const person = id => M.staff(state,id) || {name:'未配置',code:'—'};
  const date = (value,short=false) => new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',...(short?{}:{hour:'2-digit',minute:'2-digit',hour12:false})}).format(new Date(value));
  const fullDate = value => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(new Date(value));
  const clientEntry = () => ui.org==='borchers'?'review':'catalog';
  const number = a => 'SA' + a.id;
  const route = () => {const path=location.hash.slice(2).split('?')[0];return (!path||path==='home'?'client/review':path).split('/');};
  const isImportPortal=()=>['staffApply','franchiserApply'].includes(route()[0]);
  const APPROVAL_KEY=KEY+'-approval-views';
  const approvalDefaults=()=>({sales:{role:'R',staffId:1,ruleId:1,reviewId:1201,filter:'all',limit:10},reviewer:{role:'A',staffId:2,ruleId:1,reviewId:1203,filter:'all',limit:10}});
  let approval=approvalDefaults();
  try{const saved=JSON.parse(sessionStorage.getItem(APPROVAL_KEY));for(const area of ['sales','reviewer']){const v=saved?.[area];if(v&&Number.isInteger(v.staffId)&&(area==='sales'?v.role==='R':['A','B'].includes(v.role)))approval[area]={...approval[area],...v,filter:['all','waiting','handled'].includes(v.filter)?v.filter:'all',limit:Number.isInteger(v.limit)&&v.limit>=10?v.limit:10};}}catch(_){}
  const approvalArea=()=>route()[1]==='sales-review'?'sales':'reviewer';
  const reviewView=()=>approval[approvalArea()];
  const actor=()=>{const v=reviewView();return {role:v.role,staffId:v.staffId,ruleId:v.ruleId};};
  const roleName=role=>({R:'销售初审',A:'审核人 A',B:'审核人 B'})[role]||'未选择身份';
  function saveApproval(){try{sessionStorage.setItem(APPROVAL_KEY,JSON.stringify(approval));}catch(_){}}
  function reviewLink(id,who=actor()){return 'client/'+(who.role==='R'?'sales-review':'review')+'/'+id+'?rule_id='+who.ruleId+'&role='+who.role+'&staff_id='+who.staffId;}
  function listLink(area=approvalArea()){const v=approval[area];return 'client/'+(area==='sales'?'sales-review':'reviewer-list')+'?role='+v.role+'&staff_id='+v.staffId;}
  function selectReviewEntry(){
    ui.org='borchers';const v=approval.reviewer,notices=M.roleNotifications(state,v,ui.org);
    const n=M.reviewNotice(state,v.reviewId,v,ui.org)||notices.find(n=>M.eligible(state,M.get(state.applications,n.applyId),n))||notices[0];
    if(n){v.reviewId=n.applyId;v.ruleId=n.ruleId;}else v.reviewId=0;
    saveApproval();return n?reviewLink(n.applyId,v):listLink('reviewer');
  }
  function syncApprovalRoute(){
    let [side,key,id]=route();if(side!=='client'||!['review','sales-review','reviewer-list'].includes(key))return;
    const params=new URLSearchParams(location.hash.split('?')[1]||'');ui.org='borchers';
    // Preserve old R notification URLs while keeping them inside the sales experience.
    if(key==='review'&&params.get('role')==='R'){key='sales-review';history.replaceState(null,'','#/client/'+key+(id?'/'+id:'')+'?'+params);}
    const v=reviewView(),roles=key==='sales-review'?['R']:['A','B'];
    if(params.has('role'))v.role=roles.includes(params.get('role'))?params.get('role'):'';
    if(params.has('staff_id'))v.staffId=Number(params.get('staff_id'));
    if(key==='review'&&!id){history.replaceState(null,'','#/'+selectReviewEntry());return;}
    if(id){
      v.ruleId=params.has('rule_id')?Number(params.get('rule_id')):M.roleNotifications(state,v,ui.org).find(n=>String(n.applyId)===id)?.ruleId||0;
      if(M.reviewNotice(state,id,v,ui.org))v.reviewId=Number(id);
      history.replaceState(null,'','#/client/'+key+'/'+id+'?rule_id='+v.ruleId+'&role='+v.role+'&staff_id='+v.staffId);
    }else history.replaceState(null,'','#/'+listLink());
    saveApproval();
  }
  const go = path => { location.hash = '#/' + path; };
  function save() {
    try { localStorage.setItem(KEY,JSON.stringify(state)); }
    catch (_) { toast('浏览器存储不可用，关闭页面后演示数据可能丢失',true); }
  }
  function toast(message,error=false) {
    clearTimeout(toastTimer); const el=$('#toast'); el.textContent=message; el.className='visible'+(error?' error':'');
    toastTimer=setTimeout(()=>el.className='',4000);
  }
  const paths={grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',box:'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10M7 5l10 4',list:'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',truck:'M1 5h13v12H1zM14 9h4l4 4v4h-8M6 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4M18 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4',users:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2',source:'M4 4h6l2 3h8v13H4z',search:'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13M16 16l5 5',plus:'M12 5v14M5 12h14',arrow:'M5 12h14M13 6l6 6-6 6',chevron:'M9 5l7 7-7 7',check:'M5 12l4 4L19 6',close:'M6 6l12 12M18 6L6 18',upload:'M12 16V3M7 8l5-5 5 5M3 16v5h18v-5',download:'M12 3v13M7 11l5 5 5-5M3 16v5h18v-5',clock:'M12 8v5l3 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',phone:'M7 3H4a1 1 0 0 0-1 1c0 10 7 17 17 17a1 1 0 0 0 1-1v-3l-5-2-2 2a13 13 0 0 1-7-7l2-2z',info:'M12 11v6M12 7h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',refresh:'M20 7V2l-4 4M4 17v5l4-4M20 7a9 9 0 0 0-15-3M4 17a9 9 0 0 0 15 3',logout:'M10 5H4v14h6M9 12h12M17 8l4 4-4 4',cart:'M2 3h3l3 12h11l3-9H6M9 21h.01M18 21h.01',file:'M14 2H5v20h14V7zM14 2v5h5M8 12h8M8 16h6',bell:'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4',flask:'M9 2h6M10 2v7L4 20a1 1 0 0 0 1 2h14a1 1 0 0 0 1-2L14 9V2M7 16h10'};
  const icon=(name,cls='')=>`<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]||paths.box}"/></svg>`;
  const button=(label,action,attrs='',style='')=>`<button type="button" class="button ${style}" data-action="${action}" ${attrs}>${label}</button>`;
  const badge=a=>`<span class="badge s${a.status}"><i></i>${esc(M.STATUS[a.status])}</span>`;
  const avatar=(id,small=false)=>`<span class="avatar ${small?'small':''} a${id}">${esc(person(id).name.slice(-1))}</span>`;
  const options=(items,value,placeholder)=>`${placeholder!=null?`<option value="">${esc(placeholder)}</option>`:''}${items.map(item=>{const v=typeof item==='string'?item:item.value;const label=typeof item==='string'?item:item.label;return `<option value="${esc(v)}" ${String(value)===String(v)?'selected':''}>${esc(label)}</option>`;}).join('')}`;
  const field=(label,name,value='',attrs='',type='text')=>`<label class="field"><span>${label}</span><input name="${name}" value="${esc(value)}" type="${type}" ${attrs}></label>`;
  const sparkHint=(id='')=>`<small ${id?`id="${id}"`:''} class="spark-format-hint" role="note">${icon('info','spark-info-icon')}<span>仅支持 <b>OP-</b> 开头，后接 <b>9 位数字</b></span></small>`;
  const sparkField=(name,value='')=>`<label class="field spark-field"><span class="spark-label"><span class="spark-name">Spark No.</span>${sparkHint(name+'-hint')}</span><input name="${name}" value="${esc(value)}" data-spark pattern="OP-[0-9]{9}" placeholder="例如 OP-123456789" title="${M.SPARK_ERROR}" autocomplete="off" spellcheck="false" aria-describedby="${name}-hint ${name}-error" aria-invalid="${!M.validSpark(value)}"><small id="${name}-error" class="field-error" data-spark-error role="alert" ${M.validSpark(value)?'hidden':''}>${M.SPARK_ERROR}</small></label>`;
  const remarkField=(name='remark',value='')=>`<label class="field remark-field"><span>备注<em data-remark-required hidden> *</em></span><textarea name="${name}" rows="3" maxlength="500" placeholder="请输入备注（选填，最多 500 字）" aria-describedby="${name}-rule">${esc(value)}</textarea><small id="${name}-rule" class="remark-rule" data-remark-rule hidden></small></label>`;
  function updateRemarkRequirement(form){
    if(!form||!['fix-import-form','edit-application-form'].includes(form.id))return;
    const a=M.get(state.applications,form.dataset.id),input=form.elements.remark;
    if(!input||a?.org!=='borchers'||![2,3].includes(a.source))return;
    const current={...a,sampleId:form.elements.sampleId.value,qty:form.elements.qty.value,remark:input.value},grams=M.applicationWeightGrams(state,current);
    const required=grams!==null&&grams>=M.REMARK_WEIGHT_GRAMS,error=M.importRemarkError(state,current),label=input.closest('.remark-field');
    input.required=required;input.setCustomValidity(error);input.setAttribute('aria-invalid',String(!!error));
    input.placeholder=`请输入备注（${required?'必填':'选填'}，最多 500 字）`;
    label.querySelector('[data-remark-required]').hidden=!required;
    const hint=label.querySelector('[data-remark-rule]');hint.hidden=false;hint.classList.toggle('field-error',!!error);
    hint.textContent=error||(grams===null?'请选择有效样品及数量':`申请总重量 ${Number(grams.toPrecision(12))}g，${required?'备注必填':'不足 200g，备注选填'}（最多 500 字）`);
  }
  function arrangeImportRemark(){
    const form=$('#fix-import-form');if(!form)return;
    const after=document.body.classList.contains('client-view')||matchMedia('(max-width:640px)').matches?form.querySelector('.spark-field'):form.elements.qty.closest('.field');
    after.insertAdjacentElement('afterend',form.querySelector('.remark-field'));
  }
  const importRemarkNotice=()=>`<p class="import-remark-notice">${icon('info')}<span>单份重量 × 申请数量 ≥ 200g 时，备注必填。缺少备注的记录请点击“补录备注”，补全并通过校验后才会进入审批。</span></p>`;
  const dropdown=(label,content,cls='portal-dropdown')=>`<details class="${cls}"><summary class="button">${label}<span aria-hidden="true">⌄</span></summary><div class="portal-popup">${content}</div></details>`;
  const rowMenu=(content,label='操作')=>`<details class="portal-row-menu"><summary aria-label="${esc(label)}" title="${esc(label)}">⋮</summary><div class="portal-popup">${content}</div></details>`;
  function validateSparkInput(input){
    const valid=M.validSpark(input.value);input.setCustomValidity(valid?'':M.SPARK_ERROR);input.setAttribute('aria-invalid',String(!valid));input.parentElement.querySelector('[data-spark-error]').hidden=valid;return valid;
  }
  const selectField=(label,name,items,value='',placeholder)=>`<label class="field"><span>${label}</span><select name="${name}">${options(items,value,placeholder)}</select></label>`;
  const brand=()=>`<a class="brand" href="#/${route()[0] === 'admin'?'admin/applications':'client/catalog'}"><span class="brand-mark">b</span><span><strong>${ui.org==='borchers'?'borchers':'Westex'}</strong><small>${route()[0] === 'admin'?'样品管理工作台':'样品申请'}</small></span></a>`;
  function bottle(p,large=false) {
    if(p.org==='westex') return `<div class="fabric ${p.tone}"><i></i><i></i><span>${esc(p.name)}</span></div>`;
    return `<div class="bottle ${p.tone} ${large?'large':''}" aria-hidden="true"><div class="cap"></div><div class="bottle-neck"></div><div class="bottle-body"><div class="bottle-label"><b>borchers</b><span>${esc(p.name)}</span><small>Sample · ${esc(p.spec)}</small><i></i></div><div class="liquid"></div></div></div>`;
  }
  function toolbar(){return `<div class="client-business"><label>业务线 <select id="org-select">${options([{value:'borchers',label:'Borchers'},{value:'westex',label:'Westex'}],ui.org)}</select></label></div>`;}

  function adminShell(content,key) {
    const nav=[['products','样品管理'],['inventory','仓库管理'],...(ui.org==='borchers'?[['sources','项目来源管理']]:[]),['applications','样品申请中心'],['delivery','发货管理中心'],...(ui.org==='borchers'?[['reviewers','管理员设置'],['dealers','经销商设置']]:[['allocation','分配规则']])];
    const current=nav.find(n=>n[0]===key)?.[1]||'样品管理';
    const logo=`<svg class="portal-logo" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" fill="#c6d0dc"/><g fill="none" stroke="#fff" stroke-width="1"><path d="M0 15A15 15 0 0 0 15 0M0 18A18 18 0 0 0 18 0M0 21A21 21 0 0 0 21 0M0 24A24 24 0 0 0 24 0M40 16A24 24 0 0 0 16 40M40 19A21 21 0 0 0 19 40M40 22A18 18 0 0 0 22 40M40 25A15 15 0 0 0 25 40M0 26A14 14 0 0 1 14 40M0 29A11 11 0 0 1 11 40M0 32A8 8 0 0 1 8 40"/></g></svg>`;
    return `<div class="portal-shell"><aside class="portal-sidebar" aria-label="后台导航"><a class="portal-brand" href="#/home" aria-label="进入手机审批">${logo}</a><label class="portal-menu-search">${icon('search')}<input id="menu-search" type="search" placeholder="搜索菜单" aria-label="搜索菜单"></label><details class="portal-menu" open><summary>${icon('box')}<span>样品管理中心</span><span class="portal-new">NEW</span>${icon('chevron')}</summary><nav aria-label="样品管理中心">${nav.map(([id,label])=>`<a class="nav-item ${key===id?'active':''}" href="#/admin/${id}" aria-current="${key===id?'page':'false'}">${label}</a>`).join('')}</nav></details><p class="portal-nav-empty" hidden>暂无匹配菜单</p></aside>${button('','close-admin-menu','aria-label="关闭导航"','portal-nav-overlay')}<div class="portal-body"><header class="portal-top"><div class="portal-utilities">${button(icon('list'),'toggle-admin-menu','aria-label="展开后台导航"','portal-menu-toggle')}<span class="c-entry-banner"><a class="portal-utility" href="#/client/${clientEntry()}" ${ui.org==='borchers'?'data-action="enter-review"':''}>${icon('phone')}手机端演示</a></span>${ui.org==='borchers'?'<a class="portal-utility" href="#/staffApply">销售样品申请</a><a class="portal-utility" href="#/franchiserApply">经销商样品申请</a>':''}</div><div class="portal-account"><label class="sr-only" for="org-select">业务线</label><select id="org-select" aria-label="业务线">${options(['borchers','westex'].map(value=>({value,label:value==='borchers'?'Borchers':'Westex'})),ui.org)}</select><span class="admin-avatar">管</span><span>演示管理员</span></div></header><nav class="portal-breadcrumb" aria-label="面包屑"><span>样品管理中心</span><i>/</i><span aria-current="page">${current}</span></nav><main id="main" class="admin-main portal-main" data-admin-page="${key}">${content}</main></div></div>`;
  }
  const pageTitle=(title,subtitle,actions='')=>`<div class="page-heading"><div><h1>${title}</h1><p>${subtitle}</p></div><div class="heading-actions">${actions}</div></div>`;
  const empty=(title='暂无符合条件的记录',desc='调整筛选条件后再试。')=>`<div class="empty-state">${icon('file')}<h3>${title}</h3><p>${desc}</p></div>`;
  function table(headers,rows) {
    return `<div class="table-scroll"><table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.length?rows.join(''):`<tr><td colspan="${headers.length}">${empty()}</td></tr>`}</tbody></table></div>`;
  }
  function pager(total) {
    const pages=Math.max(1,Math.ceil(total/ui.pageSize));ui.page=Math.min(ui.page,pages);
    return `<div class="pagination"><span>共 ${total} 条记录 · <select id="page-size" aria-label="每页条数">${options([10,20,50].map(v=>({value:v,label:v+' 条 / 页'})),ui.pageSize)}</select></span><div>${button('上一页','page',`data-value="${ui.page-1}" ${ui.page<=1?'disabled':''}`,'small-button')}<span>${ui.page} / ${pages}</span>${button('下一页','page',`data-value="${ui.page+1}" ${ui.page>=pages?'disabled':''}`,'small-button')}</div></div>`;
  }
  const search=(placeholder)=>`<label class="search-field">${icon('search')}<input id="search-input" type="search" placeholder="${placeholder}" aria-label="${placeholder}" value="${esc(ui.query)}"></label>`;
  const chosen=value=>Array.isArray(value)?value:value?[String(value)]:[];
  function matchesApplication(a,address=a) {
    const p=product(a.sampleId),f=ui.advanced;
    if(![a.member_name,a.company,a.apply_user_name,p.name,number(a),a.spark].join(' ').toLowerCase().includes(ui.query.toLowerCase()))return false;
    for(const key of ['member_name','company','apply_user_name'])if(f[key]&&!String(a[key]||'').toLowerCase().includes(f[key].toLowerCase()))return false;
    for(const [key,value] of Object.entries({staff_code:a.staff_code,dealer_code:a.dealer_code,category:p.category,sampleId:a.sampleId,province:address.province}))if(chosen(f[key]).length&&!chosen(f[key]).includes(String(value)))return false;
    if(f.source&&String(a.source)!==f.source)return false;
    const day=fullDate(a.created).slice(0,10);return (!f.start||day>=f.start)&&(!f.end||day<=f.end);
  }
  const filteredApplications=()=>data(state.applications).filter(a=>![4,5].includes(a.status)&&(ui.filter==='all'||a.status===Number(ui.filter))&&matchesApplication(a)).sort((a,b)=>b.id-a.id);
  const filteredDeliveries=()=>state.deliveries.filter(d=>{const a=M.get(state.applications,d.applyId);return a.org===ui.org&&matchesApplication({...a,spark:[a.spark,...d.logs.map(l=>l.tracking)].join(' ')},d.address)&&(ui.filter==='all'||ui.filter==='pending'&&d.sent===0||ui.filter==='partial'&&d.sent>0&&d.sent<a.qty||ui.filter==='complete'&&d.sent===a.qty);}).sort((a,b)=>b.id-a.id);
  const dealerName=a=>state.dealers.find(d=>d.org===a.org&&d.code===a.dealer_code)?.name||'';
  function multiField(label,name,items){return `<div class="field"><span>${label}</span><details class="multi-filter"><summary>${chosen(ui.advanced[name]).length?'已选 '+chosen(ui.advanced[name]).length+' 项':'请选择'}</summary><div class="multi-options"><input type="search" class="multi-options-search" placeholder="搜索${label}" aria-label="搜索${label}" data-filter-options>${items.map(item=>{const value=typeof item==='string'?item:item.value,label=typeof item==='string'?item:item.label;return `<label><input type="checkbox" name="${name}" value="${esc(value)}" ${chosen(ui.advanced[name]).includes(String(value))?'checked':''}>${esc(label)}</label>`;}).join('')}</div></details></div>`;}
  function filterFields() {
    const f=ui.advanced,borchers=ui.org==='borchers';
    return `<form id="filter-form" class="filter-form"><div class="form-grid single"><div class="field"><span>申请提交时间</span><div class="date-range"><input name="start" type="date" aria-label="开始日期" value="${esc(f.start||'')}"><span>至</span><input name="end" type="date" aria-label="结束日期" value="${esc(f.end||'')}"></div></div>${borchers?multiField('员工代码','staff_code',state.staff.map(v=>({value:v.code,label:v.name+' '+v.code})))+multiField('经销商代码','dealer_code',data(state.dealers).map(v=>({value:v.code,label:v.name+' '+v.code}))):''}${multiField('样品类别','category',data(state.categories).map(c=>c.name))}${multiField('样品名称','sampleId',data(state.products).map(p=>({value:p.id,label:p.name})))}${multiField('省份','province',Object.keys(M.REGIONS))}${selectField('申请来源','source',Object.entries(M.SOURCES).map(([value,label])=>({value,label})),f.source,'全部')}</div><div class="form-actions">${button('重置筛选','clear-filters')}${button('取消','close')}<button class="button primary" type="submit">查询</button></div><p class="form-error" role="alert"></p></form>`;
  }
  const adminStatusLabel=status=>({1:'待审核',6:'有Spark NO.待复审',7:'无Spark NO.待初审',8:'无Spark NO.待复审'})[status]||M.STATUS[status];
  function recordTools(kind){
    const delivery=kind==='delivery',states=delivery?[{value:'pending',label:'待发货'},{value:'partial',label:'部分发货'},{value:'complete',label:'全部发货'}]:[1,2,3,...(ui.org==='borchers'?[6,7,8]:[])].map(v=>({value:v,label:adminStatusLabel(v)}));
    return `<div class="portal-tools record-tools">${[['member_name','客户姓名'],['company','公司名称'],...(ui.org==='borchers'?[['apply_user_name','样品申请人姓名']]:[])].map(([name,label])=>`<label class="search-field">${icon('search')}<input type="search" data-basic-filter="${name}" id="filter-${name}" aria-label="${label}" placeholder="请输入${label}" value="${esc(ui.advanced[name]||'')}"></label>`).join('')}<select id="record-status" aria-label="${delivery?'发货':'申请'}状态">${options([{value:'all',label:delivery?'请选择发货状态':'请选择样品申请状态'},...states],ui.filter)}</select>${button('更多筛选','advanced-filters')}${button('导出','export',`data-kind="${kind}"`)}${delivery?'':dropdown('批量审核',button('审核通过','admin-confirm','data-pass="true" '+(!ui.selected.size?'disabled':''))+button('审核拒绝','admin-confirm','data-pass="false" '+(!ui.selected.size?'disabled':'')))}</div>`;
  }
  function applicationList() {
    const filtered=filteredApplications(),pages=pager(filtered.length),visible=filtered.slice((ui.page-1)*ui.pageSize,ui.page*ui.pageSize);
    const rows=visible.map(a=>`<tr data-record="${a.id}"><td><input type="checkbox" aria-label="选择 ${number(a)}" data-select="${a.id}" ${ui.selected.has(a.id)?'checked':''} ${a.status!==1?'disabled':''}></td><td>${fullDate(a.created)}</td><td><div class="portal-id-cell"><span>${esc(adminStatusLabel(a.status))}</span>${rowMenu(button('查看申请','detail',`data-id="${a.id}"`)+button('修改','edit-application',`data-id="${a.id}" data-admin="true" ${a.status!==1?'disabled':''}`)+([1,6,7,8].includes(a.status)&&ui.org==='borchers'?button('手机审核','open-review',`data-id="${a.id}"`):''),'申请 '+number(a)+' 操作')}</div></td><td>${esc(a.approvedAt?fullDate(a.approvedAt):'—')}</td><td>${esc(a.member_name)}</td><td>${esc(a.company)}</td><td>${esc(product(a.sampleId).category)}</td>${ui.org==='borchers'?`<td>${esc(a.staff_code)}</td><td>${esc(a.dealer_code)}</td><td>${esc(a.apply_user_name)}</td><td>${esc(a.project_source)}</td><td>${esc(a.spark||'—')}</td><td>${M.SOURCES[a.source]}</td>`:`<td>${esc(a.industry)}</td>`}<td>${esc(product(a.sampleId).name)}</td><td>${a.qty}</td><td class="remark-cell">${esc(a.remark||'—')}</td>${ui.org==='westex'?`<td>${esc(a.fabric_color)}</td>`:''}<td>${esc(a.province)}</td><td>${esc(a.city)}</td><td>${esc(a.address)}</td></tr>`);
    return `<h1 class="sr-only">样品申请中心</h1><section class="panel portal-data-panel">${recordTools('applications')}${table(['选择','申请时间','审核状态','申请通过时间','客户姓名','公司名称','样品类别',...(ui.org==='borchers'?['员工代码','经销商代码','样品申请人姓名','项目来源','Spark No.','来源']:['行业']),'样品名称','申请数量','备注',...(ui.org==='westex'?['面料颜色']:[]),'省份','市/区','具体地址'],rows)}${pages}</section>`;
  }
  function nextPerson(a) {
    if(a.status===2) {const d=M.deliveryFor(state,a);return d&&d.sent===a.qty?'已全部发货':d&&d.sent?'部分发货':'待安排发货';}
    if(a.status===3)return '流程已结束';
    const names=M.reviewers(state,a).map(r=>person(r.staffId).name);
    return names.length ? '待 '+[...new Set(names)].join(' / ')+' 处理' : '未匹配到审核人';
  }
  function showAdminReview(pass){
    const records=[...ui.selected].map(id=>M.get(state.applications,id)).filter(Boolean);
    const rows=records.map(a=>{
      const grams=M.applicationWeightGrams(state,a),p=product(a.sampleId),rules=M.rulesFor(state,a);
      let target='直接进入待发货',followup=false;
      if(!pass)target='审核拒绝，流程结束';
      else try{followup=M.needsABAfterAdmin(state,a);if(followup)target=M.hasSpark(a.spark)?'转 A 审核':'转 B 审核 → A 终审';}catch(error){target=error.message;}
      const ruleLabel=r=>`${person(r.staffId).name} · A：${person(r.A).name}${M.hasSpark(a.spark)?'':' / B：'+person(r.B).name}`;
      const choice=followup?(rules.length===1?esc(ruleLabel(rules[0])):rules.length?`<select data-admin-rule="${a.id}" aria-label="申请 ${a.id} 审批规则">${options(rules.map(r=>({value:r.id,label:ruleLabel(r)})),'','请选择审批规则')}</select>`:'请先配置审批规则'):'—';
      return `<tr data-admin-preview="${a.id}"><td>${number(a)}<br>${esc(a.member_name)}</td><td>${esc(M.SOURCES[a.source])}</td><td>${esc(p.name)}<br>${esc(p.spec)}</td><td>${a.qty} 份${a.org==='borchers'?`<br>${grams===null?'重量无法计算':grams/1000+' 公斤'}`:''}</td><td>${esc(a.spark||'未填写')}</td><td>${esc(target)}</td><td>${choice}</td></tr>`;
    });
    openModal(pass?'后台审核通过':'后台审核拒绝',`<p>已选择 ${records.length} 条待初审申请。</p><div class="notice">${pass?'销售／经销商每条申请按“份数 × 样品单份重量”计算：达到 1 公斤（含），有 Spark No. 转 A，无编号转 B 后再由 A 终审；不足 1 公斤直接进入待发货。':'拒绝后申请流程结束，不会生成发货记录。'}</div><div class="admin-review-preview">${table(['申请','来源','样品 / 单份规格','申请数量 / 重量','Spark No.','本次处理结果','审批规则'],rows)}</div>`,button('取消','close')+button('确认'+(pass?'通过':'拒绝'),'admin-submit',`data-pass="${pass}"`,'primary'),true);
  }
  function progress(a) {
    if(a.adminReviewed)return `<div class="approval-track"><span class="done">${icon('check')}提交申请</span><i></i><span class="${a.status===3?'rejected':'done'}">${icon(a.status===3?'close':'check')}后台${a.status===3?'拒绝':'通过'}</span>${a.status===2?'<i></i><span>安排发货</span>':''}</div>`;
    if(a.org==='westex')return `<div class="approval-track"><span class="done">${icon('check')}提交申请</span><i></i><span class="done">${icon('check')}自动通过</span><i></i><span>安排发货</span></div>`;
    const path=a.path || (M.hasSpark(a.spark)?'A':'BA');
    const steps=[['提交',0],[a.adminInitialReview?'后台初审':'R 初审',1],...(path==='BA'?[['B 审核',7]]:[]),['A 终审',path==='BA'?8:6],['待发货',2]];
    let index=steps.findIndex(s=>s[1]===a.status);
    if(a.status===3) index=steps.findIndex(s=>s[0].startsWith((a.events.findLast?a.events.findLast(e=>e.label.includes('拒绝')):a.events.filter(e=>e.label.includes('拒绝')).slice(-1)[0])?.label[0]||'R'));
    return `<div class="approval-track">${steps.map(([label,_],i)=>`${i?'<i></i>':''}<span class="${i<index?'done':i===index?(a.status===3?'rejected':'current'):''}">${i<index?icon('check'):`<b>${i+1}</b>`}${label}</span>`).join('')}</div>`;
  }
  function facts(a) {
    const pairs=[['申请数量',a.qty],['备注',a.remark||'—'],['客户姓名',a.member_name],['联系电话',a.member_mobile],['公司名称',a.company],...(a.org==='borchers'?[['申请人',a.apply_user_name||a.member_name],['项目来源',a.project_source||'—'],['申请来源',M.SOURCES[a.source]],['员工代码',a.staff_code||'未填写'],['经销商代码',a.dealer_code||'未填写'],['Spark No.',a.spark||'未填写']]:[['行业',a.industry],['面料颜色',a.fabric_color]]),['收货地址',[a.province,a.city,a.address].join(' ')]];
    if(document.body.classList.contains('client-view')&&a.org==='borchers'){const remark=pairs.splice(1,1)[0];pairs.splice(pairs.findIndex(([label])=>label==='Spark No.')+1,0,remark);}
    return `<dl class="facts">${pairs.map(([label,value])=>`<div class="${label==='收货地址'?'wide':''}"><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
  }
  function timeline(a) {
    return `<ol class="timeline">${[...a.events].reverse().map((e,i)=>`<li class="${i===0?'latest':''}"><i></i><div><strong>${esc(e.label)}</strong><time>${date(e.at)}</time><p>${esc(e.person)}${e.detail?' · '+esc(e.detail):''}</p></div></li>`).join('')}</ol>`;
  }
  function applicationDetail(a,review=false) {
    if(!a)return empty('申请不存在','请返回列表选择申请。');
    const p=product(a.sampleId),d=M.deliveryFor(state,a);
    return `<div class="detail-summary"><span class="sample-icon ${p.tone}">${icon('flask')}</span><div><small>${number(a)} · ${M.SOURCES[a.source]}</small><h2>${esc(p.name)}</h2><p>${esc(p.spec)} <span>申请 ${a.qty} 份</span></p></div>${badge(a)}</div>${progress(a)}${a.errors.length?`<div class="notice warning">${esc(a.errors.join('；'))}</div>`:''}<section class="detail-section"><h3>申请信息</h3>${facts(a)}</section>${d?`<section class="detail-section"><div class="section-heading"><h3>发货进度</h3><span>${d.sent} / ${a.qty} 份</span></div><div class="delivery-meter"><i style="width:${d.sent/a.qty*100}%"></i></div>${d.logs.length?d.logs.map(log=>`<div class="shipment-log">${icon('truck')}<div><strong>${esc(log.tracking)}</strong><p>${date(log.at)} · ${log.qty} 份 · ${esc(log.remark)}</p><p>${(log.breakdown||[{warehouseId:log.warehouseId,qty:log.qty}]).map(b=>esc(M.get(state.warehouses,b.warehouseId)?.name||'仓库')+'：'+b.qty+' 份').join('；')}</p><p>${esc(Object.values(log.address||d.address).join(' '))}</p></div></div>`).join(''):'<p class="muted">申请已通过，等待仓库安排发货。</p>'}</section>`:''}<section class="detail-section"><h3>处理记录</h3>${timeline(a)}</section>${review?reviewActions(a):''}`;
  }
  function reviewActions(a) {
    const status={2:'审核已通过',3:'审核已拒绝',4:'导入待校验',5:'校验失败'}[a.status];
    if(status)return `<p class="audit-result" role="status">${status}</p>`;
    if(!M.eligible(state,a,actor())){
      return `<p class="audit-result" role="status">已审核</p>`;
    }
    return `<div class="audit-actions">${button('修改申请信息','edit-application',`data-id="${a.id}"`)}${button('审核拒绝','review-confirm',`data-id="${a.id}" data-pass="false"`)}${button('审核通过','review-confirm',`data-id="${a.id}" data-pass="true"`,'primary')}</div>`;
  }
  function deliveryPage() {
    const filtered=filteredDeliveries(),foot=pager(filtered.length);
    return `<h1 class="sr-only">发货管理中心</h1><section class="panel portal-data-panel">${recordTools('delivery')}${table(['申请时间','样品类别','样品名称','客户姓名','公司名称',...(ui.org==='borchers'?['员工代码','经销商代码','样品申请人姓名','项目来源','Spark No.','来源']:['行业','面料颜色']),'申请数量','备注','已发数量','发货状态','发货单号','省份','市/区','具体地址','联系电话'],filtered.slice((ui.page-1)*ui.pageSize,ui.page*ui.pageSize).map(d=>{const a=M.get(state.applications,d.applyId),complete=d.sent===a.qty,addr=d.address;return `<tr data-delivery-id="${d.id}"><td><div class="portal-id-cell"><span>${fullDate(a.created)}</span>${rowMenu(button('查看发货记录','detail',`data-id="${a.id}"`)+button('新增发货','ship',`data-id="${d.id}" ${complete?'disabled':''}`)+button('修改地址','delivery-address',`data-id="${d.id}" ${complete?'disabled':''}`),'发货 '+d.id+' 操作')}</div></td><td>${esc(product(a.sampleId).category)}</td><td>${esc(product(a.sampleId).name)}</td><td>${esc(a.member_name)}</td><td>${esc(a.company)}</td>${ui.org==='borchers'?`<td>${esc(a.staff_code)}</td><td>${esc(a.dealer_code)}</td><td>${esc(a.apply_user_name)}</td><td>${esc(a.project_source)}</td><td>${esc(a.spark||'—')}</td><td>${M.SOURCES[a.source]}</td>`:`<td>${esc(a.industry)}</td><td>${esc(a.fabric_color)}</td>`}<td>${a.qty}</td><td class="remark-cell">${esc(a.remark||'—')}</td><td>${d.sent}</td><td>${complete?'全部发货':d.sent?'部分发货':'待发货'}</td><td>${esc(d.logs.map(l=>l.tracking).join(' / ')||'—')}</td><td>${esc(addr.province)}</td><td>${esc(addr.city)}</td><td>${esc(addr.address)}</td><td>${esc(a.member_mobile)}</td></tr>`;}))}${foot}</section>`;
  }
  const filteredProducts=()=>data(state.products).filter(p=>(!ui.productCategory||p.category===ui.productCategory)&&[p.name,p.category].join(' ').toLowerCase().includes(ui.query.toLowerCase())).sort((a,b)=>b.id-a.id);
  function entityTools(kind) {return button('导入','entity-import',`data-kind="${kind}"`)+button('导出','entity-export',`data-kind="${kind}"`);}
  function entityRows(kind) {
    if(kind==='product')return [M.ENTITY_HEADERS.product,...filteredProducts().map(p=>[p.category,p.name,p.spec])];
    if(kind==='category')return [M.ENTITY_HEADERS.category,...data(state.categories).map(c=>[c.name])];
    if(kind==='dealer')return [M.ENTITY_HEADERS.dealer,...data(state.dealers).filter(d=>[d.name,d.code].join(' ').includes(ui.query)).map(d=>[d.name,d.code,d.mobile,state.staff.find(s=>s.code===d.staff_code)?.name||'',d.staff_code])];
    return [['仓库名称','分类名称','样品名称','库存数量','已发数量','剩余数量','警戒值',...(ui.org==='borchers'?['库位']:[]),'默认规格'],...filteredStock().map(s=>[M.get(state.warehouses,s.warehouseId).name,product(s.sampleId).category,product(s.sampleId).name,s.total,s.sent,s.available,s.threshold,...(ui.org==='borchers'?[s.location]:[]),product(s.sampleId).spec])];
  }
  function entityTemplate(kind) {
    const headers=kind==='stock'&&ui.org==='westex'?M.ENTITY_HEADERS.stock.slice(0,4):M.ENTITY_HEADERS[kind];
    const p=data(state.products)[0],w=data(state.warehouses)[0],examples={product:[p.category,'新样品（演示）',p.spec],category:['新类别（演示）'],dealer:['新经销商（演示）','DL003','13800000003','王琳','BYG03'],stock:[w.name,p.name,10,20,'A-01']};
    csvDownload(kind+'导入模板.xlsx',[headers,examples[kind].slice(0,headers.length)]);
  }
  function showCategories(){
    openModal('样品类别维护',`<div class="heading-actions">${entityTools('category')}${button('新增类别','entity','data-kind="category"','primary')}</div>${table(['分类名称','操作'],data(state.categories).map(c=>`<tr><td>${esc(c.name)}</td><td>${button('编辑','entity',`data-kind="category" data-id="${c.id}"`,'text-button')}${button('删除','delete-confirm',`data-kind="category" data-id="${c.id}"`,'text-button')}</td></tr>`))}`);
  }
  const filteredStock=()=>data(state.stock).filter(s=>(ui.warehouse==='all'||s.warehouseId===Number(ui.warehouse))&&(!ui.productCategory||product(s.sampleId).category===ui.productCategory)&&[product(s.sampleId).name,product(s.sampleId).category].join(' ').toLowerCase().includes(ui.query.toLowerCase()));
  function filteredLogs(){return state.stockLogs.filter(l=>{const stock=M.get(state.stock,l.stockId)||l.stockSnapshot;return stock?.org===ui.org&&(ui.logStock==='all'||String(l.stockId)===ui.logStock)&&(!ui.logStart||fullDate(l.at).slice(0,10)>=ui.logStart)&&(!ui.logEnd||fullDate(l.at).slice(0,10)<=ui.logEnd);});}
  function showStockLogs(){
    openModal('出入库记录',`<form id="log-filter"><div class="form-grid">${selectField('库存','stock',data(state.stock).map(s=>({value:s.id,label:product(s.sampleId).name+' / '+M.get(state.warehouses,s.warehouseId).name})),ui.logStock,'全部库存')}${field('开始日期','start',ui.logStart,'','date')}${field('结束日期','end',ui.logEnd,'','date')}</div><div class="form-actions">${button('导出记录','export-logs')}<button class="button primary" type="submit">查询</button></div><p class="form-error" role="alert"></p></form>${table(['样品','仓库','数量变化','类型','操作人','时间'],filteredLogs().map(l=>{const st=M.get(state.stock,l.stockId)||l.stockSnapshot;return `<tr><td>${esc(product(st.sampleId).name)}</td><td>${esc(M.get(state.warehouses,st.warehouseId).name)}</td><td>${l.qty>0?'+':''}${l.qty}</td><td>${esc(l.label)}</td><td>演示管理员</td><td>${fullDate(l.at)}</td></tr>`;}))}`,'',true);
  }
  function productsPage() {
    const products=filteredProducts(),foot=pager(products.length);
    const importMenu=`<details class="portal-import"><summary class="button">导入 <span aria-hidden="true">⌄</span></summary><div class="portal-popup">${button('下载模板','entity-template','data-kind="product"')}${button('上传 CSV','entity-import','data-kind="product"')}</div></details>`;
    return `<h1 class="sr-only">样品管理</h1><section class="panel portal-products portal-data-panel"><div class="portal-tools"><label class="sr-only" for="product-category">样品类别</label><select id="product-category" aria-label="样品类别">${options(data(state.categories).map(c=>c.name),ui.productCategory,'请选择样品类别')}</select>${search('请输入样品名称')}${button('导出','entity-export','data-kind="product"')}${importMenu}${button('类别维护','categories')}${button('新建样品','entity','data-kind="product"','primary')}</div>${table(['编号','样品类别','样品名称','默认规格'],products.slice((ui.page-1)*ui.pageSize,ui.page*ui.pageSize).map(p=>`<tr data-product-id="${p.id}"><td><div class="portal-id-cell"><span>${p.id}</span><details class="portal-row-menu"><summary aria-label="样品 ${esc(p.name)} 操作" title="修改 / 删除">⋮</summary><div class="portal-popup">${button('修改','entity',`data-kind="product" data-id="${p.id}"`)}${button('删除','delete-confirm',`data-kind="product" data-id="${p.id}"`,'danger-text')}</div></details></div></td><td>${esc(p.category)}</td><td>${esc(p.name)}</td><td>${esc(p.spec)}</td></tr>`))}${foot}</section>`;
  }
  function inventoryPage() {
    const warehouses=data(state.warehouses);if(!warehouses.some(w=>String(w.id)===ui.warehouse))ui.warehouse=String(warehouses[0]?.id||'');
    const stock=filteredStock(),foot=pager(stock.length);
    return `<h1 class="sr-only">仓库管理</h1><section class="panel portal-data-panel"><div class="portal-tools"><select id="product-category" aria-label="样品类别">${options(data(state.categories).map(c=>c.name),ui.productCategory,'请选择样品类别')}</select>${search('请输入样品名称')}${dropdown('导出',button('导出','entity-export','data-kind="stock"')+button('导出记录','stock-logs'))}${dropdown('批量导入',button('下载模板','entity-template','data-kind="stock"')+button('上传 CSV','entity-import','data-kind="stock"'),'portal-import')}${button('添加样品','entity','data-kind="stock"','primary')}</div><div class="warehouse-bar"><div class="tabs">${warehouses.map(w=>`<button class="tab ${ui.warehouse===String(w.id)?'active':''}" data-action="warehouse" data-value="${w.id}">${esc(w.name)}</button>`).join('')}</div>${button('仓库名：'+esc(M.get(state.warehouses,ui.warehouse)?.name||'')+' ✎','warehouses','','text-button')}</div>${table(['样品类别','样品名称','库存数量','已发数量','剩余数量',...(ui.org==='borchers'?['库位']:[]),'警戒值','默认规格'],stock.slice((ui.page-1)*ui.pageSize,ui.page*ui.pageSize).map(s=>`<tr data-stock-id="${s.id}"><td><div class="portal-id-cell"><span>${esc(product(s.sampleId).category)}</span>${rowMenu(button('修改','entity',`data-kind="stock" data-id="${s.id}"`)+button('删除','delete-confirm',`data-kind="stock" data-id="${s.id}"`)+button('入库','restock',`data-id="${s.id}"`)+button('查看记录','stock-logs',`data-id="${s.id}"`),'库存 '+s.id+' 操作')}</div></td><td>${esc(product(s.sampleId).name)}</td><td>${s.total}</td><td>${s.sent}</td><td class="${s.available<s.threshold?'danger-text':''}">${s.available}</td>${ui.org==='borchers'?`<td>${esc(s.location)}</td>`:''}<td>剩余数量小于${s.threshold}单位</td><td>${esc(product(s.sampleId).spec)}</td></tr>`))}${foot}</section>`;
  }
  function reviewersPage() {
    const rules=data(state.rules),foot=pager(rules.length);
    return `<h1 class="sr-only">管理员设置</h1><section class="panel portal-data-panel"><div class="portal-tools">${button('添加管理员','entity','data-kind="rule"','primary')}</div>${table(['员工姓名','员工部门','员工代码','邮箱','最终审批人A（填写Spark No.）','最终审批人B（未填写Spark No.）'],rules.slice((ui.page-1)*ui.pageSize,ui.page*ui.pageSize).map(r=>`<tr><td><div class="portal-id-cell"><span>${esc(person(r.staffId).name)}</span>${rowMenu(button('删除','delete-confirm',`data-kind="rule" data-id="${r.id}"`),'管理员 '+person(r.staffId).name+' 操作')}</div></td><td>${esc(person(r.staffId).department)}</td><td>${esc(r.staff_code)}</td><td>${esc(person(r.staffId).email)}</td><td>${esc(person(r.A).name)}</td><td>${esc(person(r.B).name)}</td></tr>`))}${foot}</section>`;
  }
  function dealersPage() {
    const dealers=data(state.dealers),foot=pager(dealers.length);
    return `<h1 class="sr-only">经销商设置</h1><section class="panel portal-data-panel"><div class="portal-tools">${button('导出','entity-export','data-kind="dealer"')}${dropdown('导入',button('下载模板','entity-template','data-kind="dealer"')+button('上传 CSV','entity-import','data-kind="dealer"'),'portal-import')}${button('添加经销商','entity','data-kind="dealer"','primary')}</div>${table(['经销商名称','经销商代码','经销商负责人手机号','对应负责销售','对应销售员工代码'],dealers.slice((ui.page-1)*ui.pageSize,ui.page*ui.pageSize).map(d=>`<tr><td><div class="portal-id-cell"><span>${esc(d.name)}</span>${rowMenu(button('修改','entity',`data-kind="dealer" data-id="${d.id}"`)+button('删除','delete-confirm',`data-kind="dealer" data-id="${d.id}"`),'经销商 '+d.name+' 操作')}</div></td><td>${esc(d.code)}</td><td>${esc(d.mobile)}</td><td>${esc(state.staff.find(s=>s.code===d.staff_code)?.name||'未分配')}</td><td>${esc(d.staff_code)}</td></tr>`))}${foot}</section>`;
  }
  function sourcesPage() {
    const list=data(state.sources).filter(s=>s.name.includes(ui.query)),foot=pager(list.length);
    return `<h1 class="sr-only">项目来源管理</h1><section class="panel portal-data-panel portal-sources"><div class="portal-tools">${search('请输入项目来源')}${button('新增','entity','data-kind="source"','primary')}</div>${table(['项目来源','状态','创建人','创建时间','更新人','更新时间'],list.slice((ui.page-1)*ui.pageSize,ui.page*ui.pageSize).map(s=>`<tr data-source-id="${s.id}"><td><div class="portal-id-cell"><span>${esc(s.name)}</span>${rowMenu(button('修改','entity',`data-kind="source" data-id="${s.id}"`)+button('删除','delete-confirm',`data-kind="source" data-id="${s.id}"`),'项目来源 '+s.name+' 操作')}</div></td><td><button type="button" class="portal-switch" role="switch" aria-label="${esc(s.name)}" aria-checked="${s.enabled}" data-action="toggle-source" data-id="${s.id}"><span></span></button></td><td>${esc(s.createdBy)}</td><td>${fullDate(s.created)}</td><td>${esc(s.updatedBy)}</td><td>${fullDate(s.updated)}</td></tr>`))}${foot}</section>`;
  }
  function allocationValues(type){return type==='省份'?Object.keys(M.REGIONS):type==='样品类别'?data(state.categories).map(c=>c.name):type==='样品名称'?data(state.products).map(p=>p.name):['能源','电力','化工','其他'];}
  function allocationPage() {
    const group=ui.allocationGroup,type=state.westexFields[group];
    return pageTitle('分配规则','Westex 自动通过；先匹配规则一，再匹配规则二。')+`<section class="panel"><div class="tabs">${[1,2].map(v=>button('规则'+(v===1?'一':'二'),'allocation-group',`data-value="${v}"`,group===v?'primary':'')).join('')}</div><div class="table-tools"><label>匹配字段 <select id="allocation-field">${options(['省份','样品类别','样品名称','行业'],type)}</select></label><span class="muted">更换字段将清空当前规则组</span></div>${table(['字段值','通知接收人'],allocationValues(type).map(value=>{const rule=state.westexRules.find(r=>r.priority===group&&r.value===value&&r.type===type);return `<tr><td>${esc(value)}</td><td><select aria-label="${esc(value)}通知接收人" data-allocation-value="${esc(value)}">${options(state.staff.map(s=>({value:s.id,label:s.name+' · '+s.code})),rule?.staffId,'未分配')}</select></td></tr>`;}))}</section>`;
  }

  function clientShell(content,key) {
    if(['review','sales-review','reviewer-list'].includes(key)){
      const sales=key==='sales-review',detail=!!route()[2];
      return `<main id="main" class="audit-page" data-approval-area="${sales?'sales':'reviewer'}"><header class="phone-page-header"><h1 class="audit-title">${sales?(detail?'销售审批详情':'销售审批单'):(detail?'审核人审批详情':'审核人审批单')}</h1><a href="#/${listLink(sales?'reviewer':'sales')}">${sales?'审核人审批单':'销售审批单'}</a></header>${content}</main>`;
    }
    const nav=[['catalog','样品目录'],['applications','申请记录'],...(ui.org==='borchers'?[['review','手机审核'],['import','批量申请']]:[])];
    return `${toolbar()}<div class="client-shell"><header class="client-header">${brand()}<nav aria-label="C 端导航">${nav.map(([id,label])=>`<a class="${key===id?'active':''}" href="#/client/${id}">${label}</a>`).join('')}</nav><span class="client-user">${avatar(1,true)}林晓</span></header><main id="main" class="client-main ${key==='review'?'review-main':''}">${content}</main><footer class="client-footer"><div><strong>${ui.org==='borchers'?'borchers':'Westex'}</strong><span>样品申请</span></div><p>演示目录，非实际产品规格或技术承诺</p></footer><nav class="mobile-nav" aria-label="手机导航">${nav.map(([id,label],i)=>`<a class="${key===id?'active':''}" href="#/client/${id}">${icon(['flask','file','check','upload'][i])}<span>${label}</span></a>`).join('')}</nav></div>`;
  }
  function catalogPage() {
    const products=data(state.products),categories=['全部样品',...new Set(products.map(p=>p.category))];
    const visible=products.filter(p=>(ui.category==='全部样品'||p.category===ui.category)&&[p.name,p.category].join(' ').toLowerCase().includes(ui.query.toLowerCase()));
    const cartCount=Object.values(ui.cart).reduce((n,v)=>n+v,0),cartKinds=Object.keys(ui.cart).length;
    return `<section class="catalog-hero"><div class="hero-copy"><div class="hero-kicker"><span></span>样品申请</div><h1>从一份样品，<br>开始新的可能。</h1><p>选择所需样品，提交项目与收货信息。<br>申请进度与寄送记录，随时可查。</p><a class="hero-link" href="#/client/applications">查看我的申请 ${icon('arrow')}</a></div><div class="hero-still"><div class="specimen-label"><span>配方探索 / 样品评估</span><b>Small samples.<br>New possibilities.</b></div><div class="hero-bottles">${bottle(products[2]||products[0],true)}${bottle(products[0],true)}</div><div class="specimen-caption">${ui.org==='borchers'?'涂料助剂演示样品':'防护面料演示样品'}<span>Sample collection</span></div></div></section><section class="catalog-section"><div class="section-heading"><div><h2>探索样品</h2><p>按应用类别选择适合项目的样品</p></div>${search('搜索样品名称')}</div><div class="category-tabs">${categories.map(c=>`<button class="${ui.category===c?'active':''}" data-action="category" data-value="${esc(c)}">${esc(c)}<span>${c==='全部样品'?products.length:products.filter(p=>p.category===c).length}</span></button>`).join('')}</div><div class="product-grid">${visible.map(p=>`<article class="product-card"><div class="product-visual ${p.tone}"><span class="product-category">${esc(p.category)}</span>${bottle(p)}</div><div class="product-info"><span class="product-code">SP${String(p.id).padStart(4,'0')}</span><h3>${esc(p.name)}</h3><p>${esc(p.description)}</p><div class="product-card-bottom"><span>${esc(p.spec)}</span>${ui.cart[p.id]?`<div class="quantity-control">${button('−','cart-minus',`data-id="${p.id}" aria-label="减少 ${esc(p.name)}"`)}<b>${ui.cart[p.id]}</b>${button('+','cart-add',`data-id="${p.id}" aria-label="增加 ${esc(p.name)}"`)}</div>`:button(icon('plus')+'选择样品','cart-add',`data-id="${p.id}"`,'small-button')}</div></div></article>`).join('')||empty('没有找到样品','试试其他名称或类别。')}</div></section>${cartCount?`<div class="cart-bar"><div>${icon('cart')}<span>已选 <b>${cartKinds}</b> 种样品 <small>共 ${cartCount} 份</small></span></div><div>${button('清空','cart-clear','','text-button')}${button('填写申请信息 '+icon('arrow'),'checkout','','primary')}</div></div>`:''}`;
  }
  function regionFields(values) {
    return selectField('省份 <em>*</em>','province',Object.keys(M.REGIONS),values.province)+selectField('市 / 区 <em>*</em>','city',M.REGIONS[values.province]||M.REGIONS['上海市'],values.city)+field('详细地址 <em>*</em>','address',values.address,'required');
  }
  function sampleFields(a) {
    const category=a.category||product(a.sampleId).category;
    return selectField('样品类别','sampleCategory',data(state.categories).map(c=>c.name),category)+selectField('样品名称','sampleId',data(state.products).filter(p=>p.category===category).map(p=>({value:p.id,label:p.name})),a.sampleId);
  }
  function customerFields(values,edit=false) {
    return `<div class="form-grid ${edit?'single':''}">${!edit?field('客户姓名 <em>*</em>','member_name',values.member_name,'required')+field('联系电话 <em>*</em>','member_mobile',values.member_mobile,'required pattern="1[0-9]{10}" maxlength="11"','tel')+field('公司名称 <em>*</em>','company',values.company,'required'):''}${ui.org==='borchers'?field('样品申请人名称','apply_user_name',values.apply_user_name):''}${ui.org==='borchers'?selectField('项目来源','project_source',data(state.sources).filter(s=>s.enabled).map(s=>s.name),values.project_source,'请选择（选填）')+selectField('对应员工','staff_code',state.staff.map(s=>({value:s.code,label:s.name+' · '+s.code})),values.staff_code,'未指定')+selectField('所属经销商','dealer_code',data(state.dealers).map(d=>({value:d.code,label:d.name})),values.dealer_code,'无经销商'):selectField('所属行业','industry',['能源','电力','化工','其他'],values.industry)+(edit?field('面料颜色','fabric_color',values.fabric_color):'')}${regionFields(values)}</div>`;
  }
  function applyPage() {
    const entries=Object.entries(ui.cart).filter(([id])=>product(id).org===ui.org);
    if(!entries.length)return `<div class="center-state">${empty('还没有选择样品','先到样品目录挑选需要申请的样品。')}<a class="button primary" href="#/client/catalog">前往样品目录</a></div>`;
    return `<a class="back-link" href="#/client/catalog">‹ 返回样品目录</a>${pageTitle('填写样品申请','确认样品与收货信息，提交后可随时查看处理进度。')}<form id="application-form" class="checkout-layout"><div><section class="panel form-panel"><div class="form-section-heading"><span>1</span><div><h2>项目与收货信息</h2><p>带 * 的为必填项</p></div></div>${customerFields(ui.draft)}</section><section class="panel form-panel"><div class="form-section-heading"><span>2</span><div><h2>申请样品</h2><p>${ui.org==='borchers'?'Spark No. 为选填项；填写时须为 OP- 后接 9 位数字。':'确认所需数量与面料颜色。'}</p></div></div>${entries.map(([id,qty])=>`<div class="checkout-sample"><span class="sample-icon ${product(id).tone}">${icon('flask')}</span><div class="checkout-sample-name"><strong>${esc(product(id).name)}</strong><small>${esc(product(id).spec)}</small></div>${field('申请数量',`qty_${id}`,qty,'required min="1" max="999"','number')}${ui.org==='borchers'?sparkField(`spark_${id}`,ui.draft['spark_'+id]||''):selectField('面料颜色','fabric_color_'+id,['藏蓝','橙色','灰色'],ui.draft['fabric_color_'+id]||ui.draft.fabric_color)}${remarkField('remark_'+id,ui.draft['remark_'+id]||'')}</div>`).join('')}</section></div><aside class="checkout-summary"><span class="summary-symbol">${icon('file')}</span><h2>申请确认</h2><dl><div><dt>样品种类</dt><dd>${entries.length} 种</dd></div><div><dt>当前业务</dt><dd>${ui.org==='borchers'?'Borchers':'Westex'}</dd></div></dl><div class="summary-note">${ui.org==='borchers'?'申请提交后由负责员工初审，再按 Spark No. 情况进入后续审核。':'申请提交后自动通过，进入待发货。'}</div><button type="submit" class="button primary full-width">提交申请 ${icon('arrow')}</button><p class="privacy-note">此为演示，不会发送真实申请或通知。</p></aside></form>`;
  }
  function clientApplications() {
    const all=data(state.applications).filter(a=>a.owner==='customer-demo');
    const visible=all.filter(a=>(ui.filter==='all'||ui.filter==='pending'&&[1,6,7,8].includes(a.status)||ui.filter==='passed'&&a.status===2||ui.filter==='rejected'&&a.status===3));
    return pageTitle('我的申请','查看样品申请、审核进度与物流记录。','<a class="button primary" href="#/client/catalog">'+icon('plus')+'申请样品</a>')+`<div class="record-tabs">${[['all','全部'],['pending','审核中'],['passed','已通过'],['rejected','已拒绝']].map(([key,label])=>`<button class="${ui.filter===key?'active':''}" data-action="filter" data-value="${key}">${label}</button>`).join('')}</div><div class="application-cards">${visible.map(a=>`<article class="application-card"><div class="application-card-top"><span>${number(a)} <small>${date(a.created)}</small></span>${badge(a)}</div><div class="application-card-body"><span class="sample-icon ${product(a.sampleId).tone}">${icon('flask')}</span><div><h3>${esc(product(a.sampleId).name)}</h3><p>${esc(product(a.sampleId).spec)} · ${a.qty} 份</p><small>${esc(a.company)}</small></div></div><div class="application-card-bottom"><span>${esc(nextPerson(a))}</span>${button('申请详情 '+icon('chevron'),'detail',`data-id="${a.id}"`,'text-button')}</div></article>`).join('')||empty()}</div>`;
  }
  function reviewPage(id) {
    const v=reviewView(),sales=approvalArea()==='sales',notice=M.reviewNotice(state,id,v,ui.org);
    const identity=`<div class="approval-identity"><span class="approval-role role-${esc(v.role)}">${roleName(v.role)}</span><strong>${esc(person(v.staffId).name)}</strong><span>${esc(person(v.staffId).code)}</span></div>`;
    const back=`<div class="audit-list-link">${button(sales?'返回销售审批单':'返回审核人审批单','review-list')}</div>`;
    if(!notice)return identity+empty('当前身份无权查看此审批单','请返回当前角色的审批列表选择单据。')+back;
    const a=M.get(state.applications,id),p=product(a.sampleId),previous=M.previousReviewer(state,a);
    const rows=[['员工代码',a.staff_code],['经销商代码',a.dealer_code],['样品申请人姓名',a.apply_user_name],['项目来源',a.project_source],['客户姓名',a.member_name],['客户手机号',a.member_mobile],['公司姓名',a.company],['申请时间',fullDate(a.created)],['样品类别',p.category],['样品名称',p.name],['申请数量',a.qty],['省份',a.province],['地区',a.city],['地址',a.address],['Spark No.',a.spark],['备注',a.remark||'—'],['上一审核人',previous]];
    const valid=M.validSpark(a.spark);
    return `${identity}<dl class="audit-fields">${rows.map(([label,value])=>label==='Spark No.'?`<div class="spark-detail-row"><dt><span class="spark-label">Spark No.${sparkHint('review-spark-hint')}</span></dt><dd class="spark-value ${valid?'':'field-error'}" aria-describedby="review-spark-hint">${esc(value||'未填写')}</dd></div>`:`<div><dt>${label}：</dt><dd>${label==='客户手机号'?`<span>${esc(value)}</span><a class="button audit-call" href="tel:${esc(String(value).replace(/[^+0-9]/g,''))}">拨打</a>`:esc(value)}</dd></div>`).join('')}</dl>${reviewActions(a)}${back}`;
  }
  function reviewRecords(){
    const v=reviewView(),notices=M.roleNotifications(state,v,ui.org);
    const list=notices.filter(n=>v.filter==='all'||(v.filter==='waiting'?n.is_checked===1:n.is_checked!==1));
    return `<div class="record-tabs">${[['waiting','待我审核'],['handled','已处理'],['all','全部通知']].map(([value,label])=>`<button class="${v.filter===value?'active':''}" data-action="review-filter" data-value="${value}">${label}</button>`).join('')}</div><div class="audit-records">${list.slice(0,v.limit).map(n=>{const a=M.get(state.applications,n.applyId);return `<button type="button" class="audit-record" data-action="review-record" data-id="${a.id}" data-rule="${n.ruleId}" data-role="${n.role}" data-staff="${n.staffId}"><span class="approval-record-heading"><strong>${roleName(n.role)}</strong><span>${v.reviewId===a.id&&v.ruleId===n.ruleId?'最近查看':''}</span></span><span>申请时间：${fullDate(a.created)}</span><span>客户名称：${esc(a.member_name)}</span><span>公司名称：${esc(a.company)}</span><span>样品申请人：${esc(a.apply_user_name)}</span><span>经销商：${esc(dealerName(a)||a.dealer_code||'—')}</span><span>项目来源：${esc(a.project_source||'—')}</span><span>样品名称：${esc(product(a.sampleId).name)}</span><span>申请数量：${a.qty}</span><span>备注：${esc(a.remark||'—')}</span><span>审核状态：${esc(M.STATUS[a.status])}</span><small class="notice-state n${n.is_checked}">${M.NOTICE_STATUS[n.is_checked]}</small></button>`;}).join('')||empty('暂无对应审批单','当前身份暂无该状态的审核通知。')}</div><p class="review-count">已显示 ${Math.min(v.limit,list.length)} / ${list.length} 条</p>${list.length>v.limit?button('加载更多（10 条）','review-more'):''}`;
  }
  function approvalListPage(){
    const sales=approvalArea()==='sales',v=reviewView(),identities=new Map();
    const add=(role,staffId)=>{if(M.staff(state,staffId)&&(sales?role==='R':['A','B'].includes(role)))identities.set(role+':'+staffId,{role,staffId});};
    data(state.rules).forEach(r=>{add('R',r.staffId);add('A',r.A);add('B',r.B);});
    state.notifications.filter(n=>M.get(state.applications,n.applyId)?.org===ui.org).forEach(n=>add(n.role,n.staffId));
    const choices=[...identities.values()].map(w=>({value:sales?w.staffId:w.role+':'+w.staffId,label:(sales?'':roleName(w.role)+' · ')+person(w.staffId).name+' · '+person(w.staffId).code}));
    return `<label class="sales-identity">${sales?'销售':'审核人'}<select id="${sales?'sales-staff':'reviewer-identity'}" aria-label="${sales?'销售':'审核人'}审批身份">${options(choices,sales?v.staffId:v.role+':'+v.staffId,'请选择身份')}</select></label><p class="approval-scope">${sales?'仅显示当前销售收到的初审通知。':'仅显示当前审核人及所选角色收到的审核通知。'}</p>${reviewRecords()}`;
  }
  function importLoginForm(){
    const sales=ui.importSource===3;
    return `<form id="import-login"><p class="import-login-hint">演示账号：${sales?'BYG03 / 13900000001':'DL001 / 13800000001'}</p><div class="form-grid single">${field(sales?'员工代码':'经销商代码','code',sales?'BYG03':'DL001','required maxlength="30"')}${field('手机号','mobile',sales?'13900000001':'13800000001','required placeholder="请输入代码绑定的手机号"','tel')}${field('验证码','sms','','required maxlength="6"')}${button('获取演示验证码','demo-sms')}<p id="sms-hint" role="status"></p></div><p class="form-error" role="alert"></p><button class="button primary" type="submit">登录</button></form>`;
  }
  function importRecord(id){
    restoreImportLogin();const a=M.get(state.applications,id),who=ui.importSession;
    if(!who)throw new Error('请先登录对应的申请身份');
    if(!a||a.org!==ui.org||a.source!==who.source||a.importIdentity!==who.code)throw new Error('当前身份不能查看此申请');
    return a;
  }
  function importPortalPage(){
    restoreImportLogin();const who=ui.importSession,f=ui.importFilters,title=(ui.importSource===3?'销售':'经销商')+'样品申请导入页面';
    const records=who?data(state.applications).filter(a=>a.source===who.source&&a.importIdentity===who.code&&['member_name','company','apply_user_name'].every(k=>!f[k]||String(a[k]||'').includes(f[k]))&&(!f.checkStatus||String(a.checkStatus??(a.status===5?2:1))===f.checkStatus)).sort((a,b)=>b.id-a.id):[];
    const pages=Math.max(1,Math.ceil(records.length/ui.importPageSize));ui.importPage=Math.min(ui.importPage,pages);
    const input=(name,label)=>`<label class="search-field">${icon('search')}<input id="import-filter-${name}" data-import-filter="${name}" type="search" placeholder="请输入${label}" aria-label="${label}" value="${esc(f[name]||'')}"></label>`;
    const cell=(a,key,value)=>`<td ${key==='remark'?'class="remark-cell"':''}>${esc(value??'')}${a.fieldErrors?.[key]?`<span class="import-cell-error" role="img" tabindex="0" aria-label="${esc(a.fieldErrors[key])}" title="${esc(a.fieldErrors[key])}">${icon('info')}</span>`:''}</td>`;
    const headers=['导入时间','员工代码','经销商代码','样品申请人姓名','项目来源','客户姓名','公司名称','样品类别','样品名称','申请数量','备注','省份','市/区','地址','手机号',`<span class="spark-label import-spark-header">Spark No.${sparkHint('import-table-spark-hint')}</span>`,'申请状态','操作'];
    const rows=records.slice((ui.importPage-1)*ui.importPageSize,ui.importPage*ui.importPageSize).map(a=>`<tr data-import-id="${a.id}"><td>${fullDate(a.created)}</td>${[['staff_code',a.staff_code],['dealer_code',a.dealer_code],['apply_user_name',a.apply_user_name],['project_source',a.project_source],['member_name',a.member_name],['company',a.company],['category',a.category||product(a.sampleId).category],['sampleName',a.sampleName||product(a.sampleId).name],['qty',a.qty],['remark',a.remark||'—'],['province',a.province],['city',a.city],['address',a.address],['member_mobile',a.member_mobile],['spark',a.spark]].map(([key,value])=>cell(a,key,value)).join('')}<td>${esc(a.status===5&&a.fieldErrors?.remark?'待补录备注':({1:'待审核',5:'校验结果错误'})[a.status]||M.STATUS[a.status])}</td><td>${button(a.status===5&&a.fieldErrors?.remark?'补录备注':'修改','fix-import',`data-id="${a.id}" ${[1,5].includes(a.status)?'':'disabled'}`,'text-button')}</td></tr>`);
    const body=`<main id="main" class="import-portal" data-import-source="${ui.importSource}"><header class="import-page-heading"><h1>${title}</h1><nav class="import-page-links" aria-label="申请页导航"><a href="#/admin/products">返回管理后台</a>${who?`<span>${esc(who.code)}</span>${button('退出','import-logout','','text-button')}`:''}</nav></header><section class="panel portal-data-panel"><div class="portal-tools import-tools">${dropdown('导入',button('下载模板','download-template')+button('导入','choose-import'))}<input id="import-file" type="file" accept=".xlsx,.xls" hidden>${input('member_name','客户姓名')}${input('company','公司名称')}${input('apply_user_name','样品申请人姓名')}<select id="import-check-status" aria-label="申请导入状态">${options([{value:'',label:'全部'},{value:'1',label:'导入成功'},{value:'2',label:'导入失败'}],f.checkStatus||'')}</select></div>${importRemarkNotice()}${table(headers,rows)}<div class="pagination"><span>共 ${records.length} 条记录 · 每页 <select id="import-page-size" aria-label="每页条数">${options([10,20,50].map(v=>({value:v,label:v})),ui.importPageSize)}</select> 条记录</span><div>${button('上一页','import-page',`data-value="${ui.importPage-1}" ${ui.importPage<=1?'disabled':''}`)}<span>${ui.importPage} / ${pages}</span>${button('下一页','import-page',`data-value="${ui.importPage+1}" ${ui.importPage>=pages?'disabled':''}`)}</div></div></section></main>`;
    return body+(who?'':`<div class="modal-overlay import-login-overlay"><section class="modal import-login-modal" role="dialog" aria-modal="true" aria-labelledby="import-login-title" tabindex="-1"><header><h2 id="import-login-title">${ui.importSource===3?'销售':'经销商'}登录</h2></header><div class="modal-content">${importLoginForm()}</div></section></div>`);
  }
  function showImportEdit(id){
    const a=importRecord(id);if(![1,5].includes(a.status))throw new Error('仅待审核及校验失败记录可修改');
    const body=`<div class="form-grid single import-edit-fields">${selectField('员工代码','staff_code',state.staff.map(p=>({value:p.code,label:p.name+' · '+p.code})),a.staff_code,'请选择员工')}${selectField('经销商代码','dealer_code',data(state.dealers).map(d=>({value:d.code,label:d.name+' · '+d.code})),a.dealer_code,'请选择经销商')}${field('样品申请人姓名','apply_user_name',a.apply_user_name)}${selectField('项目来源','project_source',data(state.sources).filter(s=>s.enabled).map(s=>s.name),a.project_source,'请选择')}${field('客户姓名','member_name',a.member_name,'required')}<div class="import-company-field">${field('公司名称','company',a.company,'required list="import-companies"')}<datalist id="import-companies">${state.companies.map(name=>`<option value="${esc(name)}"></option>`).join('')}</datalist>${button('维护公司信息','register-import-company','','text-button')}</div>${sampleFields({...a,category:a.category||product(a.sampleId).category})}${field('申请数量','qty',a.qty||1,'required min="0.01" step="any"','number')}${remarkField('remark',a.remark)}${regionFields(a)}${field('手机号','member_mobile',a.member_mobile,'required pattern="1[0-9]{10}" maxlength="11"','tel')}${sparkField('spark',a.spark)}</div>`;
    modalForm('修改申请信息','fix-import-form',body,`data-id="${id}"`,'保存并重新校验');
    arrangeImportRemark();updateRemarkRequirement($('#fix-import-form'));
    Object.entries(a.fieldErrors||{}).forEach(([key,message])=>{if(key==='remark')return;const input=$('#fix-import-form').elements[{sampleName:'sampleId',category:'sampleCategory'}[key]||key];if(input?.matches('[data-spark]')){validateSparkInput(input);return;}if(input){input.setAttribute('aria-invalid','true');const error=document.createElement('small');error.className='field-error';error.textContent=message;input.parentElement.append(error);}});
  }
  function downloadImportTemplate(){
    const headers=[...M.IMPORT_HEADERS.map(h=>h==='sparkNo'?'Spark No.':h),...M.IMPORT_CALC_HEADERS],book=XLSX.utils.book_new(),sheet=XLSX.utils.aoa_to_sheet([headers]);
    const products=data(state.products),last=Math.max(2,products.length+1);
    sheet['!cols']=headers.map((h,i)=>({wch:i>=15?30:h==='备注'||h==='地址'?36:20}));
    sheet.J1.c=[{a:'填写说明',t:'单份重量 × 申请数量 ≥ 200g 时必填，否则选填；最多 500 字。未填写的记录必须补录备注并通过校验后才能进入审批。'}];
    sheet.O1.c=[{a:'填写说明',t:'选填；仅支持大写 OP- 开头，后接 9 位数字。例如 OP-123456789。请勿输入前后空格。'}];
    for(let r=2;r<=201;r++){
      const blank=`COUNTA(A${r}:O${r})=0`,key=`SUBSTITUTE(SUBSTITUTE(SUBSTITUTE(LEN(G${r})&":"&G${r}&H${r},"~","~~"),"*","~*"),"?","~?")`;
      const note=`TRIM(SUBSTITUTE(SUBSTITUTE(SUBSTITUTE(SUBSTITUTE(SUBSTITUTE(J${r},CHAR(9)," "),CHAR(10)," "),CHAR(13)," "),CHAR(160)," "),"　"," "))`;
      const formulas={
        P:`IF(${blank},"",IFERROR(VLOOKUP(${key},'样品重量参考'!$A$2:$E$${last},5,FALSE),"未匹配样品"))`,
        Q:`IF(${blank},"",IFERROR(IF(AND(ISNUMBER(P${r}),P${r}>0,VALUE(I${r})>0),P${r}*VALUE(I${r}),"请检查样品及数量"),"请检查样品及数量"))`,
        R:`IF(${blank},"",IF(NOT(ISNUMBER(Q${r})),"请检查样品及数量",IF(LEN(${note})>500,"备注最多 500 字",IF(AND(Q${r}>=${M.REMARK_WEIGHT_GRAMS},LEN(${note})=0),"请补录备注（≥200g）",IF(LEN(${note})>0,"已填写备注","备注选填（不足200g）")))))`
      };
      for(const [column,f] of Object.entries(formulas))sheet[column+r]={t:'s',v:'',f};
    }
    sheet['!ref']='A1:R201';
    XLSX.utils.book_append_sheet(book,sheet,'样品申请导入模板');
    const notes=XLSX.utils.aoa_to_sheet([['填写项','说明'],['备注','单份重量 × 申请数量 ≥ 200g 时必填，否则选填；最多 500 字。'],['上传校验','缺少必填备注的记录不进入审批。请在列表点击“补录备注”，保存并重新校验。'],['Spark No.','选填；大写 OP- 后接 9 位数字，如 OP-123456789；请勿输入前后空格。'],['申请数量','按份填写大于 0 的数量；重量按每个样品的单份规格计算。'],['重量示例','100g/份 × 2份 = 200g；1kg/份 × 1份 = 1000g，两种情况都必须填写备注。'],['自动提示','第 2～201 行的 P～R 列自动计算单份重量、总重量和备注检查；无需填写。'],['使用限制','Excel 请启用自动计算；公式可被覆盖，上传时始终按当前样品设置重新计算。'],['样品重量参考','数据取自下载模板时的样品管理设置；设置调整后请重新下载模板。'],['项目来源',data(state.sources).filter(s=>s.enabled).map(s=>s.name).join('、')],['后台审核','销售／经销商每条申请 ≥ 1kg：后台初审通过后，有 Spark No. 转 A，无编号转 B 再转 A。'],['不足 1kg','后台审核通过后直接进入待发货；备注规则仍按 200g 判断。'],['模板使用','填写第一个工作表 A～O 列，每行一条，最多 200 条；上传前选中该工作表。'],['身份与企业','填写有效员工、经销商代码及已登记企业；登录身份决定记录所属申请列表。']]);
    notes['!cols']=[{wch:20},{wch:110}];XLSX.utils.book_append_sheet(book,notes,'填写说明');
    const weights=XLSX.utils.aoa_to_sheet([['匹配键（自动）','样品类别','样品名称','单份规格','单份重量(g)'],...products.map(p=>[p.category.length+':'+p.category+p.name,p.category,p.name,p.spec,M.sampleWeightGrams(p)??'未配置有效重量'])]);
    weights['!cols']=[{wch:45},{wch:24},{wch:26},{wch:24},{wch:26}];XLSX.utils.book_append_sheet(book,weights,'样品重量参考');
    XLSX.writeFile(book,(ui.importSource===3?'销售':'经销商')+'样品申请导入模板.xlsx');
  }
  function importPage() {
    if(ui.org!=='borchers')return empty('请切换到 Borchers 演示批量导入');
    restoreImportLogin();const identity=ui.importSession;
    const tabs=`<div class="record-tabs"><button class="${ui.importSource===3?'active':''}" data-action="import-source" data-value="3">销售申请</button><button class="${ui.importSource===2?'active':''}" data-action="import-source" data-value="2">经销商申请</button></div>`;
    if(!identity)return pageTitle('批量申请','使用身份代码、绑定手机号与演示验证码进入。')+tabs+`<section class="panel form-panel"><h2>${ui.importSource===3?'销售':'经销商'}登录</h2>${importLoginForm()}</section>`;
    const f=ui.importFilters,all=data(state.applications).filter(a=>a.source===identity.source&&a.importIdentity===identity.code),pending=all.filter(a=>a.status===4).length;
    const records=all.filter(a=>['member_name','company','apply_user_name'].every(k=>!f[k]||String(a[k]||'').includes(f[k]))&&(!f.checkStatus||String(a.checkStatus??(a.status===5?2:1))===f.checkStatus)).sort((a,b)=>b.id-a.id);
    const pages=Math.max(1,Math.ceil(records.length/15));ui.importPage=Math.min(ui.importPage,pages);
    return pageTitle('批量申请','上传后自动校验，正确记录进入初审。',button('退出当前身份','import-logout'))+tabs+`<section class="panel import-panel"><h2>导入样品申请</h2><p>当前身份：${esc(identity.code)}<br>支持 .xlsx、.xls，每次最多 200 条、2 MB。</p>${importRemarkNotice()}<div>${button('下载 Excel 模板','download-template')}${button('选择 Excel 文件','choose-import','','primary')}<input id="import-file" type="file" accept=".xlsx,.xls" hidden>${button('登记演示企业','register-company')}</div><details><summary>查看演示企业及地区说明</summary><p>已登记企业：${state.companies.map(esc).join('、')}。省市按演示地区字典校验。</p></details></section><form id="import-filter-form" class="panel form-panel"><div class="form-grid single">${field('客户姓名','member_name',f.member_name)}${field('公司名称','company',f.company)}${field('申请人','apply_user_name',f.apply_user_name)}${selectField('校验结果','checkStatus',[{value:1,label:'校验正确'},{value:2,label:'校验错误'}],f.checkStatus,'全部')}</div><div class="form-actions">${button('重置','import-clear-filters')}<button class="button primary" type="submit">查询</button></div></form><div class="section-heading"><h2>导入记录（${records.length}）</h2>${pending?'<span role="status">正在自动校验…</span>':''}</div><div class="import-records">${records.slice((ui.importPage-1)*15,ui.importPage*15).map(a=>`<article class="import-record" data-import-id="${a.id}"><header><strong>${number(a)}</strong>${badge(a)}</header><dl><div><dt>客户姓名</dt><dd>${esc(a.member_name)}</dd></div><div><dt>公司名称</dt><dd>${esc(a.company)}</dd></div><div><dt>申请人</dt><dd>${esc(a.apply_user_name)}</dd></div><div><dt>样品</dt><dd>${esc(a.sampleName||product(a.sampleId).name)} × ${a.qty}</dd></div><div><dt>导入时间</dt><dd>${date(a.created)}</dd></div></dl>${a.errors.length?`<p class="field-error">${esc(a.errors.join('；'))}</p>`:''}<footer>${button('查看详情','detail',`data-id="${a.id}"`)}${[1,5].includes(a.status)?button('修改并重新校验','fix-import',`data-id="${a.id}"`,'primary'):''}</footer></article>`).join('')||empty()}<div class="pagination">${button('上一页','import-page',`data-value="${ui.importPage-1}" ${ui.importPage<=1?'disabled':''}`)}<span>${ui.importPage} / ${pages}</span>${button('下一页','import-page',`data-value="${ui.importPage+1}" ${ui.importPage>=pages?'disabled':''}`)}</div></div>`;
  }
  function render() {
    const active=document.activeElement;const focusId=active?.id;const pos=active?.selectionStart;
    syncApprovalRoute();
    const [side,key,id]=route();
    const importPortal=isImportPortal();
    if(importPortal){const source=side==='staffApply'?3:2;if(ui.importSource!==source){ui.importSource=source;ui.importFilters={};ui.importPage=1;ui.importPageSize=20;ui.sms=null;}ui.org='borchers';restoreImportLogin();}
    const audit=side==='client'&&['review','sales-review','reviewer-list'].includes(key);
    const scroll=$('#app').scrollTop;

    document.body.classList.toggle('admin-view',side==='admin'||importPortal);
    document.body.classList.toggle('import-view',importPortal);
    document.body.classList.toggle('client-view',side==='client');
    document.body.classList.toggle('audit-view',audit);
    $('#experience-nav').hidden=side==='admin'||importPortal;$('#experience-nav').innerHTML='<a class="active" href="#/client/review" data-action="enter-review">手机端</a><a href="#/admin/products">管理后台</a>';
    const adminPages={applications:applicationList,delivery:deliveryPage,products:productsPage,inventory:inventoryPage,reviewers:reviewersPage,dealers:dealersPage,sources:sourcesPage,allocation:allocationPage};
    const clientPages={catalog:catalogPage,apply:applyPage,applications:clientApplications,review:()=>reviewPage(id),'sales-review':()=>id?reviewPage(id):approvalListPage(),'reviewer-list':approvalListPage,import:importPage};
    document.title=importPortal?(ui.importSource===3?'销售':'经销商')+'样品申请':audit?'样品申请':(side==='admin'?'管理后台':'C 端')+' · '+(ui.org==='borchers'?'Borchers':'Westex')+' 样品申请';
    $('#app').innerHTML=importPortal?importPortalPage():side==='admin'?adminShell((adminPages[key]||applicationList)(),key):clientShell((clientPages[key]||catalogPage)(),key);
    $('#app').scrollTop=scroll;
    if(importPortal&&!ui.importSession&&!focusId)$('#import-login [name="code"]').focus();
    if(focusId){const el=document.getElementById(focusId);if(el){el.focus();try{el.setSelectionRange(pos,pos);}catch(_){}}}
  }
  function openModal(title,body,footer='',wide=false) {
    lastFocus=document.activeElement;
    $('#modal-root').innerHTML=`<div class="modal-overlay"><section class="modal ${wide?'wide-modal':''}" role="dialog" aria-modal="true" aria-labelledby="modal-title" tabindex="-1"><header><h2 id="modal-title">${title}</h2>${button(icon('close'),'close','aria-label="关闭"','icon-button')}</header><div class="modal-content">${body}</div>${footer?`<footer>${footer}</footer>`:''}</section></div>`;
    document.body.classList.add('modal-open'); $('.modal').focus();
  }
  function closeModal(){ $('#modal-root').innerHTML='';document.body.classList.remove('modal-open');if(lastFocus?.isConnected)lastFocus.focus(); }
  const modalForm=(title,formId,body,attrs='',submit='保存')=>openModal(title,`<form id="${formId}" ${attrs}>${body}<p class="form-error" role="alert"></p><div class="form-actions">${button('取消','close')}<button class="button primary" type="submit">${submit}</button></div></form>`);
  function showEntity(kind,id) {
    const listName={category:'categories',product:'products',stock:'stock',rule:'rules',dealer:'dealers',source:'sources'}[kind];
    const item=M.get(state[listName],id)||{};
    let title='',body='';
    const staffOptions=state.staff.map(s=>({value:s.id,label:s.name+' · '+s.code}));
    if(kind==='category'){title=id?'编辑类别':'新增类别';body=field('分类名称','name',item.name,'required maxlength="50"');}
    if(kind==='product') {title=id?'编辑样品':'新建样品';body=selectField('样品类别','category',data(state.categories).map(c=>c.name),item.category)+field('样品名称','name',item.name,'required maxlength="60"')+field('默认规格','spec',item.spec||(ui.org==='borchers'?'100 g / 瓶':'1 m / 份'),'required')+(ui.org==='borchers'?'<p class="muted wide">填写每份重量，如 100 g / 瓶、1 kg / 份；审核按此规格计算申请总重量。</p>':'');}
    if(kind==='stock') {title=id?'编辑库存信息':'添加库存';body=selectField('样品','sampleId',data(state.products).map(p=>({value:p.id,label:p.name})),item.sampleId)+selectField('仓库','warehouseId',data(state.warehouses).map(w=>({value:w.id,label:w.name})),item.warehouseId)+field('总库存','total',item.total||1,'required min="1" max="99999"','number')+'<p class="muted">已发 '+(item.sent||0)+'；剩余 = 总库存 − 已发数量。</p>'+(ui.org==='borchers'?field('库位','location',item.location||'A-01','required'):'')+field('预警值','threshold',item.threshold??20,'required min="0"','number');}
    if(kind==='rule') {title='添加管理员';body=selectField('员工（初审管理员）','staffId',staffOptions,1)+selectField('最终审批人 A','A',staffOptions,2)+selectField('审批人 B','B',staffOptions,3)+'<div class="notice">无 Spark No. 的申请经 B 通过后，仍需 A 终审。</div>';}
    if(kind==='dealer') {title=id?'编辑经销商':'添加经销商';body=field('经销商名称','name',item.name,'required')+field('经销商代码','code',item.code,'required')+field('负责人手机号','mobile',item.mobile,'required pattern="1[0-9]{10}"','tel')+selectField('负责销售','staff_code',state.staff.map(s=>({value:s.code,label:s.name+' · '+s.code})),item.staff_code);}
    if(kind==='source') {title=id?'编辑项目来源':'新建项目来源';body=field('项目来源名称','name',item.name,'required maxlength="50"');}
    modalForm(title,'entity-form',`<div class="form-grid single">${body}</div>`,`data-kind="${kind}" data-id="${id||''}"`);
  }
  function saveEntity(form) {
    const kind=form.dataset.kind,id=form.dataset.id,values=Object.fromEntries(new FormData(form));
    const listName={category:'categories',product:'products',stock:'stock',rule:'rules',dealer:'dealers',source:'sources'}[kind];
    const original=M.get(state[listName],id),item={...original,...values};
    Object.keys(item).forEach(k=>{if(typeof item[k]==='string')item[k]=item[k].trim();});
    if(kind==='category'){if(!item.name||data(state.categories).some(c=>c.name===item.name&&c.id!==original?.id))throw new Error('类别名称为空或已存在');}
    if(kind==='product'){if(ui.org==='borchers'&&M.sampleWeightGrams(item)===null)throw new Error('请填写单份重量规格，如 100 g / 瓶或 1 kg / 份');if(data(state.products).some(p=>p.name===item.name&&p.id!==original?.id))throw new Error('样品名称已存在');item.tone=original?.tone||'sage';item.description=original?.description||'用于应用测试的演示样品。';}
    if(kind==='source'){if(data(state.sources).some(s=>s.name===item.name&&s.id!==original?.id))throw new Error('项目来源已存在');item.enabled=values.enabled==null?(original?.enabled??true):values.enabled==='true';item.created=original?.created||new Date().toISOString();item.createdBy=original?.createdBy||'演示管理员';item.updated=new Date().toISOString();item.updatedBy='演示管理员';}
    if(kind==='dealer'&&data(state.dealers).some(d=>d.code===item.code&&d.id!==original?.id))throw new Error('经销商代码已存在');
    if(kind==='stock'){
      ['sampleId','warehouseId','total','threshold'].forEach(k=>{item[k]=Number(item[k]);if(!Number.isInteger(item[k])||item[k]<0)throw new Error('库存与预警值必须为非负整数');});
      if(original && (item.sampleId!==original.sampleId||item.warehouseId!==original.warehouseId))throw new Error('已有库存的样品与仓库不能更换，请新建库存');
      if(!original&&state.stock.some(s=>s.sampleId===item.sampleId&&s.warehouseId===item.warehouseId))throw new Error('该仓库已有此样品库存');
      item.sent=original?.sent||0;Object.assign(item,M.stockValues(item.total,item.sent,item.threshold));
    }
    if(kind==='rule'){['staffId','A','B'].forEach(k=>item[k]=Number(item[k]));item.staff_code=person(item.staffId).code; if(data(state.rules).some(r=>r.staffId===item.staffId&&r.A===item.A&&r.B===item.B))throw new Error('相同管理员规则已存在');}
    item.id=original?.id||M.nextId(state);item.org=ui.org;
    if(kind==='stock' && item.available!==(original?.available||0))state.stockLogs.unshift({id:M.nextId(state),stockId:item.id,qty:item.available-(original?.available||0),label:'库存调整',at:new Date().toISOString()});
    if(kind==='category'&&original)state.products.filter(p=>p.org===ui.org&&p.category===original.name).forEach(p=>{p.category=item.name;});
    if(original)Object.assign(original,item);else state[listName].push(item);
    save();closeModal();render();toast('已保存');
  }
  function showShip(id) {
    const d=M.get(state.deliveries,id),a=M.get(state.applications,d.applyId),stocks=state.stock.filter(s=>s.sampleId===a.sampleId&&s.org===a.org);
    modalForm('新增发货','ship-form',`<div class="mini-summary"><strong>${esc(product(a.sampleId).name)}</strong><p>${number(a)} · 剩余待发 <b>${a.qty-d.sent}</b> 份</p><p>收货地址：${esc(Object.values(d.address).join(' '))}</p></div>${table([ui.org==='borchers'?'仓库 / 库位':'仓库','可用库存','本次发货'],stocks.map((s,i)=>`<tr><td>${esc(M.get(state.warehouses,s.warehouseId).name)}${ui.org==='borchers'?' / '+esc(s.location):''}</td><td>${s.available}</td><td><input aria-label="${esc(M.get(state.warehouses,s.warehouseId).name)}发货数量" name="stock_${s.id}" type="number" min="0" max="${Math.min(s.available,a.qty-d.sent)}" value="${i===0?Math.min(a.qty-d.sent,s.available):0}" required></td></tr>`))}<p id="ship-total"></p><div class="form-grid single">${field('物流单号','tracking','','required')}${field('发货备注','remark','','required')}</div>`,`data-id="${id}"`,'确认发货');updateShipTotal();
  }
  function updateShipTotal(){const form=$('#ship-form');if(form)$('#ship-total').textContent='本次合计：'+[...form.querySelectorAll('[name^="stock_"]')].reduce((n,el)=>n+Number(el.value||0),0)+' 份';}
  function showEditApplication(id,admin=false) {
    const a=M.get(state.applications,id);
    const borchers=ui.org==='borchers';
    const ownerFields=borchers?selectField('员工代码','staff_code',state.staff.map(s=>({value:s.code,label:s.name+' · '+s.code})),a.staff_code,'未指定')+selectField('经销商代码','dealer_code',data(state.dealers).map(d=>({value:d.code,label:d.code+' · '+d.name})),a.dealer_code,'无经销商')+field('样品申请人姓名','apply_user_name',a.apply_user_name)+selectField('项目来源','project_source',data(state.sources).filter(s=>s.enabled).map(s=>s.name),a.project_source,'请选择（选填）'):selectField('行业','industry',['能源','电力','化工','其他'],a.industry);
    modalForm('修改申请信息','edit-application-form',`<div class="form-grid single">${ownerFields}${sampleFields(a)}${field('申请数量','qty',a.qty,'required min="1"','number')}${admin||!borchers?remarkField('remark',a.remark):''}${borchers?'':field('面料颜色','fabric_color',a.fabric_color)}${regionFields(a)}${!admin&&borchers?sparkField('spark',a.spark)+remarkField('remark',a.remark):''}</div>`,`data-id="${id}" data-admin="${admin}"`,'保存修改');
    updateRemarkRequirement($('#edit-application-form'));
  }

  function deleteEntity(kind,id) {
    const listName={category:'categories',stock:'stock',product:'products',dealer:'dealers',source:'sources',rule:'rules'}[kind];
    if(kind==='category'&&state.products.some(p=>p.org===ui.org&&p.category===M.get(state.categories,id)?.name))throw new Error('类别下仍有样品，不能删除');
    if(kind==='stock'){const st=M.get(state.stock,id);if(state.deliveries.some(d=>{const a=M.get(state.applications,d.applyId);return a.sampleId===st.sampleId&&d.sent<a.qty;}))throw new Error('该样品仍有未完成发货，不能删除库存');state.stockLogs.filter(l=>l.stockId===id).forEach(l=>{l.stockSnapshot={...st};});}
    if(kind==='product'&&(state.applications.some(a=>a.sampleId===id)||state.stock.some(s=>s.sampleId===id)))throw new Error('此样品已有申请或库存，演示中保留相关记录，不能删除');
    if(kind==='rule'&&state.applications.some(a=>a.ruleId===id&&[6,7,8].includes(a.status)))throw new Error('该规则仍有关联的 A/B 待审申请，暂不能删除');
    state[listName]=state[listName].filter(v=>v.id!==id);save();closeModal();render();toast('已删除');
  }
  function csvDownload(filename,rows) {
    const content='\ufeff'+rows.map(row=>row.map(value=>'"'+String(value??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
    const url=URL.createObjectURL(new Blob([content],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');link.href=url;link.download=filename.replace(/\.xlsx$/i,'.csv');link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function excelDownload(filename,rows) {
    const book=XLSX.utils.book_new(),sheet=XLSX.utils.aoa_to_sheet(rows);XLSX.utils.book_append_sheet(book,sheet,'数据');XLSX.writeFile(book,filename);
  }
  function activeSheetIndex(workbook,bytes) {
    if(workbook.Workbook?.WBView?.[0]?.activeTab!=null)return Number(workbook.Workbook.WBView[0].activeTab);
    const signature=new Uint8Array(bytes);if(signature[0]!==0xd0)return 0;
    const cfb=XLSX.CFB.read(signature,{type:'array'}),stream=XLSX.CFB.find(cfb,'Workbook')||XLSX.CFB.find(cfb,'Book');
    if(!stream)return 0;
    const content=stream.content instanceof Uint8Array?stream.content:Uint8Array.from(stream.content),view=new DataView(content.buffer,content.byteOffset,content.byteLength);
    for(let offset=0;offset+4<=view.byteLength;){const type=view.getUint16(offset,true),size=view.getUint16(offset+2,true);if(offset+4+size>view.byteLength)break;if(type===0x003d&&size>=12)return view.getUint16(offset+14,true);offset+=4+size;}
    return 0;
  }
  async function fileRows(file) {
    if(file.size>2*1024*1024)throw new Error('演示文件请小于 2 MB');
    if(/\.csv$/i.test(file.name))return M.parseCSV(await file.text());
    if(!/\.xlsx?$/i.test(file.name))throw new Error('请选择 xlsx、xls 或 csv 文件');
    const bytes=await file.arrayBuffer(),workbook=XLSX.read(bytes,{type:'array',sheetRows:202,cellFormula:false,cellHTML:false,cellStyles:false});
    if(!workbook.SheetNames.length)throw new Error('Excel 中没有工作表');
    return XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[activeSheetIndex(workbook,bytes)]||workbook.SheetNames[0]],{header:1,defval:'',blankrows:false,raw:false});
  }
  function exportData(kind) {
    const statusText=status=>({6:'有Spark NO.待复审',7:'无Spark NO.待初审',8:'无Spark NO.待复审'})[status]||M.STATUS[status];
    if(ui.org==='westex'){
      if(kind==='applications')csvDownload('Westex样品申请.xlsx',[['审核状态','客户姓名','公司名称','样品类别','样品名称','申请数量','备注','省份','市','详细地址','面料颜色'],...filteredApplications().map(a=>[statusText(a.status),a.member_name,a.company,product(a.sampleId).category,product(a.sampleId).name,a.qty,a.remark||'',a.province,a.city,a.address,a.fabric_color])]);
      if(kind==='delivery')csvDownload('Westex样品发货.xlsx',[['申请提交时间','样品分类','样品名称','客户姓名','公司名称','申请数量','备注','已发数量','发货状态','省','市','详情地址','客户电话','面料颜色'],...filteredDeliveries().map(d=>{const a=M.get(state.applications,d.applyId);return [fullDate(a.created),product(a.sampleId).category,product(a.sampleId).name,a.member_name,a.company,a.qty,a.remark||'',d.sent,d.sent===a.qty?'全部发货':d.sent?'部分发货':'待发货',d.address.province,d.address.city,d.address.address,a.member_mobile,a.fabric_color];})]);return toast('已导出当前筛选结果（全部页）');
    }
    if(kind==='applications')csvDownload('样品申请.xlsx',[['申请时间','审核状态','申请通过时间','客户姓名','公司名称','样品类别','样品名称','申请数量','备注','员工代码','经销商代码','经销商公司名称','样品申请人名称','项目来源','Spark No','来源','省份','市','详细地址'],...filteredApplications().map(a=>[fullDate(a.created),statusText(a.status),a.approvedAt?fullDate(a.approvedAt):'',a.member_name,a.company,product(a.sampleId).category,product(a.sampleId).name,a.qty,a.remark||'',a.staff_code,a.dealer_code,dealerName(a),a.apply_user_name,a.project_source,a.spark,a.source===1?'用户填写':M.SOURCES[a.source],a.province,a.city,a.address])]);
    if(kind==='delivery')csvDownload('样品发货.xlsx',[['申请提交时间','样品分类','样品名称','申请kg','员工代码','经销商代码','经销商公司名称','样品申请人名称','项目来源','客户姓名','公司名称','发货状态','发货单号','省','市','详情地址','客户电话','Spark No','申请数量','备注','已发数量','发货kg'],...filteredDeliveries().map(d=>{const a=M.get(state.applications,d.applyId),addr=d.address;return [fullDate(a.created),product(a.sampleId).category,product(a.sampleId).name,a.org==='borchers'&&M.applicationWeightGrams(state,a)!==null?M.applicationWeightGrams(state,a)/1000:'',a.staff_code,a.dealer_code,dealerName(a),a.apply_user_name,a.project_source,a.member_name,a.company,d.sent===a.qty?'全部发货':d.sent?'部分发货':'待发货',d.logs.map(l=>l.tracking).join(' / '),addr.province,addr.city,addr.address,a.member_mobile,a.spark,a.qty,a.remark||'',d.sent,a.org==='borchers'&&M.sampleWeightGrams(product(a.sampleId))!==null?d.sent*M.sampleWeightGrams(product(a.sampleId))/1000:''];})]);
    toast('已导出当前筛选结果（全部页）');
  }

  function guide() {
    openModal('演示说明',`<div class="guide-content"><p>本 Demo 使用虚构样品与人员，数据保存在当前浏览器。多个标签页可同步查看同一条申请。</p><ol><li><b>C 端申请：</b>在样品目录选择样品，填写收货信息及可选的 Spark No.。</li><li><b>手机审核：</b>切换 R 王琳、B 刘涛、A 陈敏，体验逐级审核。</li><li><b>后台发货：</b>审核完成后进入发货管理，可分批发货并扣减对应库存。</li><li><b>后台直审：</b>销售／经销商申请按份数和样品规格计算重量；达到 1 公斤时，后台初审后有编号转 A，无编号转 B→A，其他待初审记录直接通过。</li></ol><div class="notice">申请使用 Excel 导入，后台数据使用 CSV 导入；身份登录、企业和地区校验使用本地演示数据。微信、邮件、短信及物流服务未接入。</div><p class="muted">界面重新组织了代码中的功能。申请记录页与时间线用于直观演示；权限按所选身份模拟，不能用于生产环境。</p></div>`,button('开始体验','close','','primary'));
  }
  document.addEventListener('click', e => {
    if(e.target.closest('.portal-sidebar a'))document.body.classList.remove('admin-menu-open');
    document.querySelectorAll('.multi-filter[open]').forEach(menu=>{if(!menu.contains(e.target))menu.open=false;});
    document.querySelectorAll('.portal-import[open],.portal-row-menu[open],.portal-dropdown[open]').forEach(menu=>{if(e.target.closest('[data-action]')||!menu.contains(e.target))menu.open=false;});
    const target=e.target.closest('[data-action]');if(!target)return;
    const a=target.dataset.action,id=Number(target.dataset.id),value=target.dataset.value;
    try {
      if(a==='toggle-admin-menu')return document.body.classList.toggle('admin-menu-open');
      if(a==='close-admin-menu')return document.body.classList.remove('admin-menu-open');
      if(a==='close')return closeModal();
      if(a==='guide')return guide();
      if(a==='reset')return openModal('重置演示数据', '<p>将清除本 Demo 的本地操作记录，并恢复预置的申请、审核规则和库存。</p>',button('取消','close')+button('确认重置','reset-confirm','','primary'));
      if(a==='reset-confirm'){state=M.seed();ui.selected.clear();ui.cart={};ui.filter='all';ui.query='';ui.productCategory='';approval=approvalDefaults();saveApproval();ui.page=1;ui.advanced={};ui.importSession=null;importLogins={};localStorage.removeItem(LOGIN_KEY);save();closeModal();render();return toast('演示数据已重置');}
      if(a==='filter'){ui.filter=value;ui.page=1;ui.selected.clear();return render();}
      if(a==='page'){ui.page=Number(value);return render();}
      if(a==='warehouse'){ui.warehouse=value;ui.page=1;return render();}
      if(a==='category'){ui.category=value;return render();}
      if(a==='cart-add'){ui.cart[id]=(ui.cart[id]||0)+1;return render();}
      if(a==='cart-minus'){ui.cart[id]--;if(ui.cart[id]<=0)delete ui.cart[id];return render();}
      if(a==='cart-clear'){ui.cart={};return render();}
      if(a==='checkout')return go('client/apply');
      if(a==='enter-review'){
        e.preventDefault();const destination=selectReviewEntry();
        if(location.hash==='#/'+destination){$('#app').scrollTop=0;return render();}
        return go(destination);
      }
      if(a==='detail')return openModal('申请详情',applicationDetail(M.get(state.applications,id)),button('关闭','close'),true);
      if(a==='open-review'){const record=M.get(state.applications,id),r=M.reviewers(state,record)[0]||state.notifications.find(n=>n.applyId===id&&['A','B'].includes(n.role))||state.notifications.find(n=>n.applyId===id);if(!r)return toast('此单据没有手机审核通知',true);return go(reviewLink(id,r));}
      if(a==='review-list')return go(listLink());
      if(a==='review-filter'){reviewView().filter=value;reviewView().limit=10;saveApproval();$('#app').scrollTop=0;return render();}
      if(a==='review-more'){reviewView().limit+=10;saveApproval();return render();}
      if(a==='review-record'){
        const who={role:target.dataset.role,staffId:Number(target.dataset.staff),ruleId:Number(target.dataset.rule)};
        if(who.role!==actor().role||who.staffId!==actor().staffId||!M.reviewNotice(state,id,who,ui.org))return toast('当前身份无权查看此审批单',true);
        return go(reviewLink(id,who));
      }
      if(a==='review-confirm'){target.disabled=true;M.review(state,id,actor(),target.dataset.pass==='true');save();render();return toast(target.dataset.pass==='true'?'审核已通过':'审核已拒绝');}
      if(a==='admin-confirm')return showAdminReview(target.dataset.pass==='true');
      if(a==='admin-submit'){const rules=Object.fromEntries([...document.querySelectorAll('[data-admin-rule]')].map(el=>[el.dataset.adminRule,el.value]));const records=M.adminReview(state,[...ui.selected],target.dataset.pass==='true',rules),forwarded=records.filter(a=>[6,7].includes(a.status)).length;ui.selected.clear();save();closeModal();render();return toast(forwarded?`已处理 ${records.length} 条，其中 ${forwarded} 条转入 A/B 审核`:'批量审核已完成');}
      if(a==='edit-application')return showEditApplication(id,target.dataset.admin==='true');
      if(a==='entity')return showEntity(target.dataset.kind,id);
      if(a==='delete-confirm')return openModal('确认删除','<p>删除后，该配置将从本地演示数据中移除。</p>',button('取消','close')+button('确认删除','delete-submit',`data-kind="${target.dataset.kind}" data-id="${id}"`,'primary'));
      if(a==='delete-submit')return deleteEntity(target.dataset.kind,id);
      if(a==='toggle-source'){const s=M.get(state.sources,id);s.enabled=!s.enabled;s.updated=new Date().toISOString();s.updatedBy='演示管理员';save();render();return toast(s.enabled?'项目来源已启用':'项目来源已停用');}
      if(a==='ship')return showShip(id);
      if(a==='delivery-address'){const d=M.get(state.deliveries,id);return modalForm('修改发货地址','delivery-address-form',`<div class="form-grid single">${regionFields(d.address)}</div>`,`data-id="${id}"`);}
      if(a==='advanced-filters'){openModal('更多筛选',filterFields());$('.modal').classList.add('filter-drawer');return;}
      if(a==='clear-filters'){ui.advanced={};ui.query='';ui.filter='all';ui.page=1;ui.selected.clear();closeModal();return render();}
      if(a==='demo-sms'){const form=$('#import-login'),v=Object.fromEntries(new FormData(form));M.importIdentity(state,ui.importSource,v.code,v.mobile);ui.sms={source:ui.importSource,code:v.code,mobile:v.mobile};$('#sms-hint').textContent='演示验证码：123456（不发送短信）';return;}
      if(a==='import-logout'){delete importLogins[ui.importSource];localStorage.setItem(LOGIN_KEY,JSON.stringify(importLogins));ui.importSession=null;return render();}

      if(a==='register-company')return modalForm('登记演示企业','company-form',field('企业名称','name','','required'));

      if(a==='restock')return modalForm('样品入库','restock-form',field('新增入库数量','qty',10,'required min="1"','number'),`data-id="${id}"`,'确认入库');
      if(a==='stock-logs'){ui.logStock=id?String(id):'all';ui.logStart='';ui.logEnd='';return showStockLogs();}
      if(a==='categories')return showCategories();
      if(a==='entity-export')return csvDownload(target.dataset.kind+'导出.xlsx',entityRows(target.dataset.kind));
      if(a==='entity-template')return entityTemplate(target.dataset.kind);
      if(a==='entity-import')return openModal('导入数据',`<p>使用当前页面模板。最多 200 条；整批校验通过后保存。库存导入为新增入库量，Borchers 同仓同样品累计入库。</p>${button('下载模板','entity-template',`data-kind="${target.dataset.kind}"`)}<label class="field"><span>上传 CSV</span><input id="entity-file" data-kind="${target.dataset.kind}" type="file" accept=".csv"></label>`);
      if(a==='export-logs')return csvDownload('库存操作记录.xlsx',[['样品类别','样品名称','仓库名','导入库存数量','操作人','入库时间'],...filteredLogs().map(l=>{const st=M.get(state.stock,l.stockId)||l.stockSnapshot;return [product(st.sampleId).category,product(st.sampleId).name,M.get(state.warehouses,st.warehouseId).name,l.qty,'演示管理员',fullDate(l.at)];})]);
      if(a==='allocation-group'){ui.allocationGroup=Number(value);return render();}
      if(a==='allocation-field-confirm'){M.setAllocationField(state,ui.allocationGroup,value);save();closeModal();render();return toast('当前规则组已清空并切换字段');}

      if(a==='warehouses')return modalForm('仓库设置','warehouse-form',data(state.warehouses).map(w=>field('仓库名称','warehouse_'+w.id,w.name,'required')).join(''));
      if(a==='export')return exportData(target.dataset.kind);
      if(a==='import-source'){ui.importSource=Number(value);ui.importPage=1;ui.importFilters={};restoreImportLogin();return render();}
      if(a==='import-page'){ui.importPage=Number(value);return render();}
      if(a==='import-clear-filters'){ui.importFilters={};ui.importPage=1;return render();}
      if(a==='choose-import')return $('#import-file').click();
      if(a==='download-template')return downloadImportTemplate();
      if(a==='register-import-company'){importRecord($('#fix-import-form').dataset.id);const name=$('#fix-import-form').elements.company.value.trim();if(!name)throw new Error('请先填写公司名称');if(!state.companies.includes(name))state.companies.push(name);save();return toast('演示企业已登记，请保存申请信息');}
      if(a==='fix-import')return showImportEdit(id);
    } catch(error){if(a==='review-confirm')target.disabled=false;toast(error.message,true);}
  });
  document.addEventListener('submit',e=>{
    const form=e.target;if(!(form instanceof HTMLFormElement))return;e.preventDefault();
    const values=Object.fromEntries(new FormData(form)),id=Number(form.dataset.id);
    try{
      if(form.id==='application-form'){
        const fields={...values};Object.keys(fields).filter(k=>k.startsWith('qty_')||k.startsWith('spark_')||k.startsWith('remark_')||k.startsWith('fabric_color_')).forEach(k=>delete fields[k]);
        const items=Object.keys(ui.cart).map(sampleId=>({sampleId,qty:Number(values['qty_'+sampleId]),spark:values['spark_'+sampleId]||'',remark:values['remark_'+sampleId]||'',fabric_color:values['fabric_color_'+sampleId]||fields.fabric_color||''}));
        const records=M.createApplications(state,ui.org,fields,items);ui.cart={};ui.draft={...ui.draft,...fields};save();go('client/applications');toast(`申请已提交，共 ${records.length} 条`);return;
      }
      if(form.id==='log-filter'){if(values.start&&values.end&&values.start>values.end)throw new Error('结束日期不能早于开始日期');ui.logStock=values.stock||'all';ui.logStart=values.start;ui.logEnd=values.end;return showStockLogs();}
      if(form.id==='entity-form')return saveEntity(form);
      if(form.id==='ship-form'){M.shipMany(state,id,Object.entries(values).filter(([k,v])=>k.startsWith('stock_')&&Number(v)!==0).map(([k,v])=>({id:Number(k.slice(6)),num:Number(v)})),values.tracking,values.remark);save();closeModal();render();return toast('发货已登记，对应库存已扣减');}
      if(form.id==='restock-form'){M.restock(state,id,values.qty);save();closeModal();render();return toast('入库已完成');}
      if(form.id==='edit-application-form'){M.editApplication(state,id,values,form.dataset.admin==='true'?'admin':actor());save();closeModal();render();return toast('信息已保存，请继续完成审核');}
      if(form.id==='category-form'){const name=values.name.trim();if(data(state.categories).some(c=>c.name===name))throw new Error('类别名称已存在');state.categories.push({id:M.nextId(state),org:ui.org,name});save();closeModal();render();return toast('类别已添加');}
      if(form.id==='warehouse-form'){for(const w of data(state.warehouses))w.name=values['warehouse_'+w.id].trim();save();closeModal();render();return toast('仓库名称已更新');}
      if(form.id==='fix-import-form'){restoreImportLogin();M.editImport(state,id,values,ui.importSession);save();closeModal();render();scheduleImportValidation();return toast('已保存，正在自动校验');}
      if(form.id==='delivery-address-form'){M.editDeliveryAddress(state,id,values);save();closeModal();render();return toast('发货地址已更新');}
      if(form.id==='import-filter-form'){ui.importFilters=values;ui.importPage=1;return render();}
      if(form.id==='filter-form'){if(values.start&&values.end&&values.start>values.end)throw new Error('结束日期不能早于开始日期');ui.advanced={...ui.advanced,...values};const data=new FormData(form);for(const k of ['staff_code','dealer_code','category','sampleId','province'])ui.advanced[k]=data.getAll(k);ui.page=1;ui.selected.clear();closeModal();return render();}
      if(form.id==='company-form'){const name=values.name.trim();if(!name)throw new Error('请填写企业名称');if(!state.companies.includes(name))state.companies.push(name);save();closeModal();render();return toast('演示企业已登记');}
      if(form.id==='import-login'){
        const identity=M.importIdentity(state,ui.importSource,values.code.trim(),values.mobile.trim());
        if(!ui.sms||ui.sms.source!==identity.source||ui.sms.code!==identity.code||ui.sms.mobile!==identity.mobile||values.sms!=='123456')throw new Error('请获取并填写正确的演示验证码');
        ui.importSession={...identity,expires:Date.now()+10*60*60*1000};importLogins[ui.importSource]=ui.importSession;localStorage.setItem(LOGIN_KEY,JSON.stringify(importLogins));ui.sms=null;ui.importFilters={};ui.importPage=1;render();return toast('已登录演示身份');
      }

    }catch(error){const err=form.querySelector('.form-error');if(err)err.textContent=error.message;else toast(error.message,true);}
  });
  document.addEventListener('input',e=>{
    if(e.target.dataset.importFilter){ui.importFilters[e.target.dataset.importFilter]=e.target.value;ui.importPage=1;clearTimeout(searchTimer);searchTimer=setTimeout(render,180);return;}
    if(e.target.matches('[data-filter-options]')){const query=e.target.value.trim();e.target.parentElement.querySelectorAll('label').forEach(label=>label.hidden=!label.textContent.includes(query));return;}
    if(e.target.dataset.basicFilter){ui.advanced[e.target.dataset.basicFilter]=e.target.value;ui.page=1;ui.selected.clear();clearTimeout(searchTimer);searchTimer=setTimeout(render,150);return;}
    if(e.target.id==='menu-search'){const links=[...document.querySelectorAll('.portal-menu .nav-item')];links.forEach(link=>link.hidden=!link.textContent.includes(e.target.value.trim()));$('.portal-menu').open=true;$('.portal-nav-empty').hidden=links.some(link=>!link.hidden);return;}
    if(e.target.matches('[data-spark]'))validateSparkInput(e.target);
    if(['qty','remark'].includes(e.target.name))updateRemarkRequirement(e.target.closest('form'));
    if(e.target.closest('#ship-form'))updateShipTotal();
    if(e.target.id==='search-input'){ui.query=e.target.value;ui.page=1;clearTimeout(searchTimer);searchTimer=setTimeout(render,150);}
    if(e.target.closest('#application-form'))ui.draft[e.target.name]=e.target.value;
  });
  document.addEventListener('invalid',e=>{if(e.target.matches('[data-spark]'))validateSparkInput(e.target);},true);
  document.addEventListener('change',async e=>{
    if(e.target.id==='import-check-status'){ui.importFilters.checkStatus=e.target.value;ui.importPage=1;return render();}
    if(e.target.id==='import-page-size'){ui.importPageSize=Number(e.target.value);ui.importPage=1;return render();}
    if(e.target.closest('.multi-filter')&&e.target.type==='checkbox'){const menu=e.target.closest('.multi-filter'),count=menu.querySelectorAll('input:checked').length;menu.querySelector('summary').textContent=count?'已选 '+count+' 项':'请选择';return;}
    if(e.target.id==='record-status'){ui.filter=e.target.value;ui.page=1;ui.selected.clear();return render();}
    if(['sales-staff','reviewer-identity'].includes(e.target.id)){const v=reviewView(),[role,staffId]=e.target.id==='sales-staff'?['R',e.target.value]:e.target.value.split(':');v.role=role||'';v.staffId=Number(staffId)||0;v.ruleId=0;v.reviewId=0;v.limit=10;saveApproval();history.replaceState(null,'','#/'+listLink());$('#app').scrollTop=0;return render();}
    if(e.target.id==='product-category'){ui.productCategory=e.target.value;ui.page=1;return render();}
    if(e.target.id==='source-status'){ui.filter=e.target.value;ui.page=1;return render();}
    if(e.target.id==='org-select'){ui.org=e.target.value;ui.productCategory='';ui.advanced={};ui.query='';ui.filter='all';ui.cart={};ui.page=1;ui.category='全部样品';ui.warehouse='all';ui.selected.clear();closeModal();const [side,key]=route();if(ui.org==='westex'&&['reviewers','sources','dealers','review','reviewer-list','sales-review','import'].includes(key))go(side==='admin'?'admin/applications':'client/catalog');else render();}
    if(e.target.id==='entity-file'&&e.target.files[0]){try{if(!/\.csv$/i.test(e.target.files[0].name))throw new Error('后台数据导入仅支持 csv 文件');const rows=await fileRows(e.target.files[0]);M.importEntities(state,ui.org,e.target.dataset.kind,rows);save();closeModal();render();toast('导入已完成');}catch(error){toast(error.message,true);e.target.value='';}return;}
    if(e.target.id==='allocation-field'){const value=e.target.value;e.target.value=state.westexFields[ui.allocationGroup];return openModal('更换匹配字段','<p>此操作将清空当前规则组的员工分配，另一组保持原设置。</p>',button('取消','close')+button('清空并更换','allocation-field-confirm',`data-value="${esc(value)}"`,'primary'));}
    if(e.target.dataset.allocationValue){const value=e.target.dataset.allocationValue,group=ui.allocationGroup;state.westexRules=state.westexRules.filter(r=>!(r.priority===group&&r.value===value));if(e.target.value)state.westexRules.push({id:M.nextId(state),priority:group,type:state.westexFields[group],value,staffId:Number(e.target.value)});save();render();}
    if(e.target.id==='page-size'){ui.pageSize=Number(e.target.value);ui.page=1;render();}
    const form=e.target.closest('form');
    if(form&&e.target.name==='province'&&form.id!=='filter-form'){const city=form.querySelector('[name="city"]');if(city)city.innerHTML=options(M.REGIONS[e.target.value]||[],'','请选择市 / 区');}
    if(form&&e.target.name==='sampleCategory'){form.querySelector('[name="sampleId"]').innerHTML=options(data(state.products).filter(p=>p.category===e.target.value).map(p=>({value:p.id,label:p.name})),'','请选择样品');}
    if(form&&['sampleCategory','sampleId','qty'].includes(e.target.name))updateRemarkRequirement(form);
    if(e.target.dataset.select){const id=Number(e.target.dataset.select);if(e.target.checked)ui.selected.add(id);else ui.selected.delete(id);render();}
    if(e.target.closest('#application-form'))ui.draft[e.target.name]=e.target.value;
    if(e.target.id==='import-file'&&e.target.files[0]){
      try{restoreImportLogin();if(!ui.importSession)throw new Error('请先登录对应的申请身份');if(!/\.xlsx?$/i.test(e.target.files[0].name))throw new Error('Borchers 申请导入仅支持 xlsx、xls');const source=ui.importSource,identity={...ui.importSession},org=ui.org,rows=await fileRows(e.target.files[0]);restoreImportLogin();if(ui.importSource!==source||ui.org!==org||!ui.importSession||ui.importSession.code!==identity.code)throw new Error('申请身份已切换，请在当前页面重新导入');const results=M.importRows(state,org,rows,source,identity);ui.importPage=1;ui.importFilters={};save();render();scheduleImportValidation();toast(`已读取 ${results.length} 条，正在校验，通过后才会提交`);}catch(error){toast(error.message,true);e.target.value='';}
    }
  });
  document.addEventListener('keydown',e=>{
    const modal=$('.modal');if(!modal){if(e.key==='Escape'){document.querySelectorAll('.portal-import[open],.portal-row-menu[open],.portal-dropdown[open]').forEach(menu=>menu.open=false);document.body.classList.remove('admin-menu-open');}return;}if(e.key==='Escape'){closeModal();return;}
    if(e.key==='Tab'){const elements=[...modal.querySelectorAll('button:not([disabled]),a[href],input:not([hidden]),select,textarea')].filter(el=>el.offsetParent!==null);if(!elements.length)return;const first=elements[0],last=elements[elements.length-1];if(e.shiftKey&&(document.activeElement===first||document.activeElement===modal)){e.preventDefault();last.focus();}else if(!e.shiftKey&&(document.activeElement===last||document.activeElement===modal)){e.preventDefault();first.focus();}}
  });
  matchMedia('(max-width:640px)').addEventListener('change',arrangeImportRemark);
  window.addEventListener('hashchange',()=>{document.body.classList.remove('admin-menu-open');ui.productCategory='';closeModal();ui.query='';ui.advanced={};ui.filter='all';ui.page=1;ui.selected.clear();$('#app').scrollTop=0;render();window.scrollTo(0,0);});
  window.addEventListener('storage',e=>{if(e.key===KEY&&e.newValue){try{const next=JSON.parse(e.newValue);if(next.version===1){state=M.migrate(next);ui.selected.clear();closeModal();render();scheduleImportValidation();toast('另一页面的操作已同步');}}catch(_){}}});
  $('#app').addEventListener('scroll',()=>{const el=$('#app');if(['sales-review','reviewer-list'].includes(route()[1])&&!route()[2]&&el.scrollTop+el.clientHeight>=el.scrollHeight-12&&el.querySelector('[data-action="review-more"]')){reviewView().limit+=10;saveApproval();render();}},{passive:true});

  save();render();scheduleImportValidation();
})();
