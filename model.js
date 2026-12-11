(function (root) {
  'use strict';
  const STATUS = {1:'待初审',2:'审核通过',3:'审核拒绝',4:'导入待校验',5:'校验失败',6:'有 Spark No. 待 A 审核',7:'无 Spark No. 待 B 审核',8:'无 Spark No. 待 A 终审'};
  const REGIONS = {'上海市':['浦东新区','徐汇区','闵行区','黄浦区'],'北京市':['朝阳区','海淀区','东城区'],'广东省':['广州市','深圳市','佛山市','东莞市'],'江苏省':['南京市','苏州市','无锡市'],'浙江省':['杭州市','宁波市','绍兴市'],'山东省':['济南市','青岛市'],'四川省':['成都市','绵阳市'],'湖北省':['武汉市','宜昌市']};
  const NOTICE_STATUS = {1:'待您审核',2:'您已审核',3:'他人已审核',4:'后台已审核'};
  const SOURCES = {1:'客户申请',2:'经销商导入',3:'销售导入'};
  const stamp = () => new Date().toISOString();
  const copy = value => JSON.parse(JSON.stringify(value));
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  // Mirrors PHP !empty() for the string field used by the original approval branch.
  const hasSpark = value => value != null && value !== '' && value !== '0' && value !== 0 && value !== false;
  const SPARK_ERROR = '请输入 OP-＋9 位数字';
  const validSpark = value => value == null || value === '' || typeof value === 'string' && value.length === 12 && /^OP-[0-9]{9}$/.test(value);
  const validateSpark = value => check(validSpark(value), SPARK_ERROR);
  function sampleWeightGrams(product) {
    const match=String(product?.spec||'').normalize('NFKC').trim().match(/^(\d+(?:\.\d+)?)\s*(kg|g|千克|公斤|克)(?:\s*\/\s*(?:份|瓶|包|袋|桶|罐|盒|支|件))?$/i);
    if(!match)return null;
    const grams=Number(match[1])*(/^(kg|千克|公斤)$/i.test(match[2])?1000:1);
    return Number.isFinite(grams)&&grams>0?grams:null;
  }
  function applicationWeightGrams(state,a) {
    const product=get(state.products,a.sampleId),grams=sampleWeightGrams(product),qty=Number(a.qty);
    if(!product||product.org!==a.org||grams===null||!Number.isFinite(qty)||qty<=0)return null;
    const total=grams*qty;
    return Number.isFinite(total)?total:null;
  }
  function needsABAfterAdmin(state,a) {
    if(a.org!=='borchers'||![2,3].includes(Number(a.source)))return false;
    const grams=applicationWeightGrams(state,a);
    check(grams!==null,`申请 ${a.id} 无法计算重量，请在样品管理中填写有效的单份规格（如 100 g / 瓶、1 kg / 份）`);
    return grams>=1000;
  }
  const REMARK_WEIGHT_GRAMS = 200;
  function importRemarkError(state,a) {
    if(a.org!=='borchers'||![2,3].includes(Number(a.source)))return '';
    const grams=applicationWeightGrams(state,a);
    if(grams===null)return '无法计算申请重量，请检查样品单份重量及申请数量';
    return grams>=REMARK_WEIGHT_GRAMS&&!String(a.remark??'').trim()
      ? `申请总重量 ${Number(grams.toPrecision(12))}g，达到 200g，必须补录备注后才能提交` : '';
  }
  const normalizeRemark = value => {const text=String(value??'').trim();check(text.length<=500,'备注最多填写 500 字');return text;};
  const get = (list, id) => list.find(item => String(item.id) === String(id));
  const nextId = (state) => ++state.sequence;
  const staff = (state, id) => get(state.staff, id);
  function rulesFor(state, application) {
    const dealer = state.dealers.find(d => d.org === application.org && d.code === application.dealer_code);
    let codes = [application.staff_code, dealer && dealer.staff_code].filter(Boolean);
    if (!codes.length) codes = [state.defaults[application.org]];
    return state.rules.filter(r => r.org === application.org && r.staff_code && codes.includes(r.staff_code));
  }
  function stage(application) {
    return ({1:'R',6:'A',7:'B',8:'A'})[application.status] || '';
  }
  function reviewers(state, application) {
    if (application.org !== 'borchers' || !stage(application)) return [];
    if (application.status === 1) return rulesFor(state, application).map(r => ({role:'R',staffId:r.staffId,ruleId:r.id}));
    const rule = get(state.rules, application.ruleId);
    return rule ? [{role:stage(application),staffId:rule[stage(application)],ruleId:rule.id}] : [];
  }
  function eligible(state, application, actor) {
    if (!actor) return undefined;
    const matches = reviewers(state, application).filter(r => r.role === actor.role && String(r.staffId) === String(actor.staffId) && (!actor.ruleId || String(r.ruleId) === String(actor.ruleId)));
    return matches.length === 1 ? matches[0] : undefined;
  }
  function notify(state, a) {
    state.notifications ||= [];
    reviewers(state,a).forEach(r => {
      const key = [a.id,a.status,r.role,r.staffId,r.ruleId].join(':');
      const old = state.notifications.find(n => n.id === key);
      if (!old) state.notifications.push({id:key,applyId:a.id,stage:a.status,...r,is_checked:1,created:stamp()});
      else if (old.is_checked === 3 && !old.processedAt) old.is_checked=1;
    });
  }
  function settleNotifications(state,a,matching,admin=false) {
    (state.notifications||[]).filter(n=>n.applyId===a.id&&n.is_checked===1).forEach(n=>{
      if(admin)n.is_checked=4;
      else if(n.role===matching.role){
        if(n.staffId===matching.staffId&&n.ruleId===matching.ruleId)n.is_checked=2;
        // The PHP controller combines recipient != and rule != with AND.
        else if(n.staffId!==matching.staffId&&n.ruleId!==matching.ruleId)n.is_checked=3;
      }
      if(n.is_checked!==1)n.processedAt=stamp();
    });
  }
  function notificationList(state,actor) {
    return (state.notifications||[]).filter(n=>String(n.staffId)===String(actor.staffId))
      .sort((a,b)=>a.is_checked-b.is_checked||b.created.localeCompare(a.created)||b.applyId-a.applyId);
  }
  // The source endpoint groups by employee; the requested demo views additionally separate roles.
  function roleNotifications(state,actor,org) {
    if(!actor||!['R','A','B'].includes(actor.role))return [];
    return notificationList(state,actor).filter(n=>n.role===actor.role&&get(state.applications,n.applyId)?.org===org);
  }
  function reviewNotice(state,id,actor,org) {
    return roleNotifications(state,actor,org).find(n=>String(n.applyId)===String(id)&&String(n.ruleId)===String(actor.ruleId));
  }
  function previousReviewer(state,a) {
    if(a.adminInitialReview&&[6,7].includes(a.status))return '后台管理员';
    const rule=get(state.rules,a.ruleId);
    if(!rule)return '';
    const id=({2:rule.A,6:rule.staffId,7:rule.staffId,8:rule.B})[a.status];
    return id?staff(state,id)?.name||'':'';
  }
  function migrate(state) {
    state.companies ||= ['澄川新材料（演示）','星禾涂料（演示）'];
    state.staff.forEach((s,i)=>{s.mobile ||= '1390000000'+(i+1);});
    state.sources.forEach(s=>{s.created ||= '2026-12-09T02:00:00.000Z';s.updated ||= s.created;s.createdBy ||= '演示管理员';s.updatedBy ||= '演示管理员';});
    state.stock.forEach(s=>{s.total ??= s.available+s.sent;});
    state.deliveries.forEach(d=>{const a=get(state.applications,d.applyId);d.address ||= {province:a.province,city:a.city,address:a.address};});
    state.applications.forEach(a=>{
      a.remark ??= '';
      a.approvedAt ||= a.status===2 ? a.events.find(e=>['A 审核通过','后台审核通过','自动审核通过'].includes(e.label))?.at || a.created : '';
      if(a.source!==1)a.importIdentity ||= a.source===2?a.dealer_code:a.staff_code;
    });
    if(!state.notifications){
      state.notifications=[];
      // Legacy demos did not store notices. Only migration reconstructs their best available history.
      state.applications.filter(a=>a.org==='borchers'&&![4,5].includes(a.status)).forEach(a=>{
        const r=get(state.rules,a.ruleId);
        const initial={...a,status:1};notify(state,initial);
        if(a.status!==1){
          const initialNotice=state.notifications.filter(n=>n.applyId===a.id);
          initialNotice.forEach(n=>{n.is_checked=a.adminReviewed||a.adminInitialReview?4:r&&n.ruleId===r.id?2:3;});
          if(!a.adminReviewed&&r){
            const stages=a.path==='BA'?[7,8]:[6];
            stages.forEach(stageId=>{
              const role=stageId===7?'B':'A';
              const wasReviewed=a.events.some(e=>e.label.startsWith(role+' 审核'));
              if(a.status===stageId||wasReviewed){notify(state,{...a,status:stageId});state.notifications.filter(n=>n.applyId===a.id&&n.stage===stageId).forEach(n=>{n.is_checked=a.status===stageId?1:2;});}
            });
          }
        }
        state.notifications.filter(n=>n.applyId===a.id).forEach(n=>{n.created=a.created;n.inferred=true;});
      });
    }
    state.westexFields ||= {1:state.westexRules.find(r=>r.priority===1)?.type||'省份',2:state.westexRules.find(r=>r.priority===2)?.type||'样品类别'};
    if((state.revision||0)<3){
      state.applications.filter(a=>a.org==='borchers'&&a.source===1&&a.company).forEach(a=>{if(!state.companies.includes(a.company))state.companies.push(a.company);});
      state.applications.forEach(a=>{if(a.source!==1)a.checkStatus ??= a.status===4?-1:a.status===5?2:1;});
    }
    if((state.revision||0)<4){
      // Update only untouched fixture values; preserve custom records for explicit correction.
      const fixtures={1201:['SP-2026-1209','OP-202601209'],1203:['SP-2026-1186','OP-202601186'],1206:['SP-2026-1120','OP-202601120'],1211:['SP-2026-1101','OP-202601101']};
      state.applications.forEach(a=>{const pair=fixtures[a.id];if(a.org==='borchers'&&pair&&a.spark===pair[0])a.spark=pair[1];});
    }
    state.revision=5;
    return state;
  }
  function event(application, label, person, detail = '') {
    application.events.push({label,person,detail,at:stamp()});
  }
  function deliveryFor(state, application) {
    return state.deliveries.find(d => d.applyId === application.id);
  }
  function createDelivery(state, application) {
    check(!deliveryFor(state, application), '该申请已经生成发货记录');
    state.deliveries.unshift({id:nextId(state),applyId:application.id,sent:0,logs:[],address:{province:application.province,city:application.city,address:application.address}});
  }
  function westexRecipient(state, application) {
    const p = get(state.products,application.sampleId);
    const values = {'省份':application.province,'样品类别':p?.category,'样品名称':p?.name,'行业':application.industry};
    const rule = [...state.westexRules].sort((a,b)=>a.priority-b.priority).find(r=>values[r.type]===r.value);
    return rule ? staff(state,rule.staffId) : null;
  }
  function validateFields(state, org, data) {
    for (const [field, label] of Object.entries({member_name:'客户姓名',member_mobile:'联系电话',company:'公司名称',province:'省份',city:'市 / 区',address:'详细地址'})) check(String(data[field] || '').trim(), '请填写' + label);
    check(/^1\d{10}$/.test(data.member_mobile), '请输入 11 位手机号');
    if (org === 'borchers' && data.project_source) check(state.sources.some(s => s.org === org && s.enabled && s.name === data.project_source), '请选择启用中的项目来源');
  }
  function createApplications(state, org, fields, items, source = 1) {
    validateFields(state, org, fields);
    check(items.length, '请至少选择一种样品');
    items.forEach(item => {
      const p = get(state.products, item.sampleId);
      check(p && p.org === org, '所选样品不存在');
      check(Number.isInteger(Number(item.qty)) && Number(item.qty) > 0, '申请数量必须为正整数');
      if(org==='borchers')validateSpark(item.spark);
      normalizeRemark(item.remark??fields.remark);
    });
    if(org==='borchers'&&source===1&&fields.company){state.companies ||= [];if(!state.companies.includes(fields.company))state.companies.push(fields.company);}
    return items.map(item => {
      const application = {id:nextId(state),org,source,owner:'customer-demo',...copy(fields),sampleId:Number(item.sampleId),qty:Number(item.qty),remark:normalizeRemark(item.remark??fields.remark),spark:String(item.spark ?? '').trim(),fabric_color:String(item.fabric_color ?? fields.fabric_color ?? ''),status:org === 'westex' ? 2 : 1,ruleId:0,path:'',created:stamp(),events:[],errors:[]};
      event(application, source === 1 ? '提交申请' : '导入校验通过', fields.apply_user_name || fields.member_name, SOURCES[source]);
      state.applications.unshift(application);
      notify(state,application);
      if (org === 'westex') {
        const recipient = westexRecipient(state,application);
        event(application, '自动审核通过', 'Westex', '进入待发货；'+(recipient?'通知接收人：'+recipient.name:'未匹配到通知接收人'));
        application.approvedAt=stamp();
        createDelivery(state, application);
      }
      return application;
    });
  }
  function review(state, id, actor, pass) {
    const a = get(state.applications, id);
    check(a && [1,6,7,8].includes(a.status), '申请当前不在可审核阶段');
    const matching = eligible(state, a, actor);
    check(matching, '当前身份不能审核此申请，请切换到对应审核人');
    if(pass&&a.org==='borchers')validateSpark(a.spark);
    const before = a.status;
    settleNotifications(state,a,matching);
    if (!pass) a.status = 3;
    else if (before === 1) { a.path = hasSpark(a.spark) ? 'A' : 'BA'; a.status = hasSpark(a.spark) ? 6 : 7; }
    else if (before === 7) a.status = 8;
    else a.status = 2;
    a.ruleId = matching.ruleId;
    event(a, actor.role + ' ' + (pass ? '审核通过' : '审核拒绝'), staff(state, actor.staffId).name, pass ? STATUS[a.status] : '申请已结束');
    if (a.status === 2) {a.approvedAt=stamp();createDelivery(state, a);}
    else notify(state,a);
    return a;
  }
  function adminReview(state, ids, pass, ruleSelections={}) {
    check(ids.length, '请先选择申请');
    check(new Set(ids.map(String)).size===ids.length,'不能重复选择同一申请');
    const applications = ids.map(id => get(state.applications, id));
    check(applications.every(a => a && a.status === 1), '后台仅支持审核待初审申请；A/B 阶段请从手机审核入口处理');
    const plans=applications.map(a=>{
      if(!pass)return {a};
      if(a.org==='borchers')validateSpark(a.spark);
      if(a.org==='borchers'&&[2,3].includes(Number(a.source)))check(Number.isFinite(Number(a.qty))&&Number(a.qty)>0,'申请数量必须大于 0');
      if(!needsABAfterAdmin(state,a))return {a};
      const rules=rulesFor(state,a),selected=ruleSelections[a.id];
      const rule=selected?rules.find(r=>String(r.id)===String(selected)):rules.length===1?rules[0]:null;
      check(rule,`申请 ${a.id} 请先选择有效的审批规则`);
      check(staff(state,rule.A)&&(hasSpark(a.spark)||staff(state,rule.B)),`申请 ${a.id} 的 A/B 审核人未配置完整`);
      return {a,rule};
    });
    plans.forEach(({a,rule}) => {
      settleNotifications(state,a,null,true);
      if(rule){
        a.ruleId=rule.id;a.path=hasSpark(a.spark)?'A':'BA';a.status=hasSpark(a.spark)?6:7;
        a.adminInitialReview=true;
        event(a,'后台初审通过','后台管理员',`${a.qty} 份 × ${get(state.products,a.sampleId).spec}，共 ${applicationWeightGrams(state,a)/1000} 公斤；${STATUS[a.status]}`);
        notify(state,a);
      }else{
        a.status = pass ? 2 : 3;
        a.adminReviewed = true;
        event(a, pass ? '后台审核通过' : '后台审核拒绝', '后台管理员', pass ? '直接进入待发货' : '申请已结束');
        if (pass) {a.approvedAt=stamp();createDelivery(state, a);}
      }
    });
    return applications;
  }
  function validateRegion(values) {
    check(REGIONS[values.province]?.includes(values.city), '省份与市区不匹配，请选择演示地区字典中的省市');
  }
  function editApplication(state, id, values, actor) {
    const a = get(state.applications,id);
    check(a && (actor==='admin'?a.status===1:[1,6,7,8].includes(a.status)), '当前申请不能修改');
    check(actor==='admin'||eligible(state,a,actor), '请使用当前审核人的身份修改');
    const allowed=['qty','remark','sampleId','province','city','address','staff_code','dealer_code','apply_user_name','project_source','industry','fabric_color',...(actor==='admin'?[]:['spark'])];
    if(a.org==='borchers'&&actor!=='admin')validateSpark('spark' in values?values.spark:a.spark);
    const update={};allowed.forEach(k=>{if(k in values)update[k]=['qty','sampleId'].includes(k)?Number(values[k]):String(values[k]).trim();});
    const updated={...a,...update},p=get(state.products,updated.sampleId);
    normalizeRemark(updated.remark);
    validateFields(state,a.org,updated);validateRegion(updated);
    check(p&&p.org===a.org,'所选样品不存在');
    check(Number.isInteger(updated.qty)&&updated.qty>0,'申请数量必须为正整数');
    const remarkError=importRemarkError(state,updated);check(!remarkError,remarkError);
    Object.assign(a,update);
    if(actor!=='admin'){
      // edit() updates notice flags using the application's saved rule_id, without advancing its stage.
      (state.notifications||[]).filter(n=>n.applyId===a.id&&n.is_checked===1&&n.role===actor.role&&n.staffId===actor.staffId&&n.ruleId===a.ruleId).forEach(n=>{n.is_checked=2;n.processedAt=stamp();});
    }
    event(a,'修改申请信息',actor==='admin'?'后台管理员':staff(state,actor.staffId).name,'审核阶段保持不变');
  }
  function shipMany(state,id,entries,tracking,remark) {
    const d=get(state.deliveries,id);check(d,'发货记录不存在');
    const a=get(state.applications,d.applyId);check(a.status===2,'申请尚未审核通过');
    check(Array.isArray(entries)&&entries.length,'请填写至少一个库存的发货数量');
    const rows=entries.map(e=>({s:get(state.stock,e.id),qty:Number(e.num)}));
    check(new Set(entries.map(e=>String(e.id))).size===entries.length,'同一库存不能重复提交');
    rows.forEach(({s,qty})=>{
      check(s&&s.org===a.org&&s.sampleId===a.sampleId,'请选择对应样品的库存');
      check(Number.isInteger(qty)&&qty>0,'发货数量必须为正整数');
      check(qty<=s.available,'库存不足，请调整数量或补充库存');
    });
    const qty=rows.reduce((n,r)=>n+r.qty,0);
    check(qty<=a.qty-d.sent,'不能超过剩余待发数量');
    check(String(tracking||'').trim(),'请填写物流单号');check(String(remark||'').trim(),'请填写发货备注');
    const at=stamp(),breakdown=[];
    rows.forEach(({s,qty})=>{
      s.total ??= s.available+s.sent;s.available-=qty;s.sent+=qty;
      breakdown.push({stockId:s.id,warehouseId:s.warehouseId,location:s.location,qty});
      state.stockLogs.unshift({id:nextId(state),stockId:s.id,qty:-qty,label:'样品发货',at});
    });
    d.sent+=qty;d.address ||= {province:a.province,city:a.city,address:a.address};
    const log={qty,tracking:String(tracking).trim(),remark:String(remark).trim(),warehouseId:rows[0].s.warehouseId,breakdown,address:copy(d.address),at};d.logs.push(log);
    event(a,d.sent===a.qty?'全部发货':'部分发货','仓库管理员',qty+' 份 · '+log.tracking);return d;
  }
  function ship(state,id,stockId,quantity,tracking,remark) {return shipMany(state,id,[{id:stockId,num:quantity}],tracking,remark);}
  function editDeliveryAddress(state,id,values) {
    const d=get(state.deliveries,id);check(d,'发货记录不存在');const a=get(state.applications,d.applyId);
    check(d.sent<a.qty,'全部发货后不能修改地址');validateRegion(values);check(String(values.address||'').trim(),'请填写详细地址');
    d.address={province:values.province,city:values.city,address:String(values.address).trim()};
    event(a,'修改发货地址','仓库管理员',Object.values(d.address).join(' '));
  }
  function stockValues(total,sent,threshold) {
    total=Number(total);threshold=Number(threshold);
    check(Number.isInteger(total)&&total>=1&&total<=99999,'总库存必须为 1～99999 的整数');
    check(total>=sent,'总库存不能小于已发数量');
    check(Number.isInteger(threshold)&&threshold>=0&&threshold<=99999,'预警值必须为 0～99999 的整数');
    return {total,sent,available:total-sent,threshold};
  }
  function restock(state, stockId, qty) {
    const s=get(state.stock,stockId);qty=Number(qty);check(s,'库存记录不存在');
    check(Number.isInteger(qty)&&qty>0,'入库数量必须为正整数');
    const update=stockValues((s.total??s.available+s.sent)+qty,s.sent,s.threshold);Object.assign(s,update);
    state.stockLogs.unshift({id:nextId(state),stockId:s.id,qty,label:'样品入库',at:stamp()});
  }
  function parseCSV(text) {
    text = text.replace(/^\uFEFF/, '');
    const rows = []; let row = [], cell = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === '"') {
        if (quoted && text[i + 1] === '"') { cell += '"'; i++; }
        else quoted = !quoted;
      } else if (c === ',' && !quoted) { row.push(cell); cell = ''; }
      else if ((c === '\n' || c === '\r') && !quoted) {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); if (row.some(v => v.trim())) rows.push(row); row = []; cell = '';
      } else cell += c;
    }
    check(!quoted, 'CSV 引号未闭合，请检查文件');
    row.push(cell); if (row.some(v => v.trim())) rows.push(row);
    return rows;
  }
  const CSV_HEADERS = ['员工代码','经销商代码','样品申请人名称','项目来源','客户姓名','公司名称','样品分类','样品名称','申请数量','省份','市区','地址','手机号','sparkNo'];
  const IMPORT_HEADERS = [...CSV_HEADERS.slice(0,9),'备注',...CSV_HEADERS.slice(9)];
  const IMPORT_CALC_HEADERS = ['单份重量(g，自动计算)','申请总重量(g，自动计算)','备注检查(自动提示)'];
  const HEADER_ALIASES={'样品申请人姓名':'样品申请人名称','样品类别':'样品分类','市/区':'市区','详细地址':'地址','Spark No.':'sparkNo','Spark No':'sparkNo','SparkNO':'sparkNo'};
  function importIdentity(state,source,code,mobile) {
    source=Number(source);check([2,3].includes(source),'请选择销售或经销商身份');
    const account=(source===3?state.staff:state.dealers).find(s=>s.code===code&&(source===3||s.org==='borchers'));
    check(account,'身份代码不存在');check(account.mobile===mobile,'手机号与身份代码不匹配');return {source,code,mobile};
  }
  function importErrors(state,a) {
    const errors={};
    if(!validSpark(a.spark))errors.spark=SPARK_ERROR;
    for(const [k,label] of Object.entries({staff_code:'员工代码',dealer_code:'经销商代码',apply_user_name:'样品申请人',member_name:'客户姓名',company:'公司名称',address:'地址',member_mobile:'手机号'}))if(!String(a[k]||'').trim())errors[k]=label+'不能为空';
    const staffOK=a.source===3?state.staff.some(s=>s.code===a.staff_code):state.dealers.some(d=>d.org===a.org&&d.staff_code===a.staff_code);
    if(!staffOK)errors.staff_code=a.source===3?'员工代码不存在':'员工代码未关联经销商';
    if(!state.dealers.some(d=>d.org===a.org&&d.code===a.dealer_code))errors.dealer_code='经销商代码不存在';
    if(!(state.companies||[]).includes(a.company))errors.company='公司尚未登记';
    if(!state.sources.some(s=>s.org===a.org&&s.enabled&&s.name===a.project_source))errors.project_source='项目来源不存在或已停用';
    if(!REGIONS[a.province])errors.province='省份不存在于演示地区字典';
    if(!REGIONS[a.province]?.includes(a.city))errors.city='省份与市区不匹配';
    const p=state.products.find(p=>p.org===a.org&&p.name===a.sampleName&&p.category===a.category);
    if(!p){errors.sampleName='样品名称或类别不存在';errors.category='样品名称或类别不存在';}
    if(!Number.isFinite(Number(a.qty))||Number(a.qty)<=0)errors.qty='申请数量必须大于 0';
    if(p&&!errors.qty){const error=importRemarkError(state,{...a,sampleId:p.id});if(error)errors[sampleWeightGrams(p)===null?'sampleName':'remark']=error;}
    if(String(a.remark||'').length>500)errors.remark='备注最多填写 500 字';
    return {errors,sampleId:p?.id||0};
  }
  function importRows(state,org,rows,source,identity) {
    check(org==='borchers','批量导入用于 Borchers');check(rows.length>1,'文件没有申请数据');
    const headers=rows[0].map(v=>{const h=String(v||'').trim();return HEADER_ALIASES[h]||h;});
    while(headers.length&&!headers[headers.length-1])headers.pop();
    if(headers.length===18&&IMPORT_CALC_HEADERS.every((h,i)=>headers[i+15]===h))headers.splice(15);
    const remarkIndex=headers.indexOf('备注'),baseHeaders=headers.filter(h=>h!=='备注');
    check((headers.length===14&&remarkIndex===-1||headers.length===15&&[9,14].includes(remarkIndex))&&CSV_HEADERS.every((h,i)=>baseHeaders[i]===h),'表头不匹配，请使用下载的模板');
    const inputRows=rows.slice(1).filter(row=>row.slice(0,headers.length).some(v=>String(v??'').trim()));
    check(inputRows.length,'文件没有申请数据');check(inputRows.length<=200,'单次演示最多导入 200 条');check(identity&&identity.source===Number(source),'请先登录对应导入身份');
    importIdentity(state,source,identity.code,identity.mobile);
    return inputRows.map(row=>{
      const [staff_code,dealer_code,apply_user_name,project_source,member_name,company,category,sampleName,qty,province,city,address,member_mobile,spark]=CSV_HEADERS.map(h=>h==='sparkNo'?String(row[headers.indexOf(h)]??''):String(row[headers.indexOf(h)]??'').trim());
      const remark=remarkIndex===-1?'':String(row[remarkIndex]??'').trim();
      const a={id:nextId(state),org,source:Number(source),owner:'import:'+source+':'+identity.code,importIdentity:identity.code,staff_code,dealer_code,apply_user_name,project_source,member_name,company,category,sampleName,qty:Number(qty)||0,remark,province,city,address,member_mobile,spark,sampleId:0,status:4,checkStatus:-1,ruleId:0,path:'',created:stamp(),events:[],errors:[],fieldErrors:{}};
      event(a,'导入待校验',identity.code);state.applications.unshift(a);return a;
    });
  }
  function validatePendingImports(state,identity) {
    const records=state.applications.filter(a=>a.status===4&&[2,3].includes(a.source)&&(!identity||a.source===identity.source&&a.importIdentity===identity.code));
    records.forEach(a=>{
      const result=importErrors(state,a);a.fieldErrors=result.errors;a.errors=[...new Set(Object.values(result.errors))];a.sampleId=result.sampleId;
      a.status=a.errors.length?5:1;a.checkStatus=a.errors.length?2:1;
      event(a,a.status===1?'导入校验通过':'导入校验失败',a.importIdentity,a.errors.join('；'));
      if(a.status===1)notify(state,a);
    });return records;
  }
  function validateImports(state,identity) {
    check(identity,'请先登录导入身份');importIdentity(state,identity.source,identity.code,identity.mobile);
    return validatePendingImports(state,identity);
  }
  function editImport(state,id,values,identity) {
    const a=get(state.applications,id);check(a&&[1,5].includes(a.status),'仅待初审及校验失败记录可重新校验');
    check(identity&&a.source===identity.source&&a.importIdentity===identity.code,'当前身份不能修改此记录');
    importIdentity(state,identity.source,identity.code,identity.mobile);
    const p=get(state.products,values.sampleId);check(p&&p.org===a.org,'请选择样品');
    validateSpark('spark' in values?values.spark:a.spark);
    normalizeRemark('remark' in values?values.remark:a.remark);
    const remarkError=importRemarkError(state,{...a,...values,sampleId:p.id});check(!remarkError,remarkError);
    const keys=['staff_code','dealer_code','apply_user_name','project_source','member_name','company','qty','remark','province','city','address','member_mobile','spark'];
    keys.forEach(k=>{if(k in values)a[k]=k==='qty'?Number(values[k]):String(values[k]).trim();});
    a.sampleName=p.name;a.category=p.category;a.sampleId=p.id;a.status=4;a.checkStatus=-1;a.errors=[];a.fieldErrors={};
    event(a,'修改后待校验',identity.code);
  }

  const ENTITY_HEADERS={product:['样品类别','样品名称','样品规格'],category:['分类名称'],dealer:['经销商名称','经销商代码','经销商负责人手机号','对应负责销售','对应销售员工代码'],stock:['仓库名称','样品名称','库存','预警值','库位']};
  function importEntities(state,org,kind,rows) {
    const headers=kind==='stock'&&org==='westex'?ENTITY_HEADERS.stock.slice(0,4):ENTITY_HEADERS[kind];
    check(headers&&rows.length>1&&rows.length<=201,'请按模板导入 1～200 条数据');
    check(headers.every((h,i)=>h===String(rows[0][i]||'').trim()),'表头不匹配，请下载此页面模板');
    const draft=copy(state);
    rows.slice(1).forEach((row,index)=>{
      const v=Array.from({length:headers.length},(_,i)=>String(row[i]??'').trim());
      try {
        if(kind==='category'){
          check(v[0],'分类名称不能为空');check(!draft.categories.some(c=>c.org===org&&c.name===v[0]),'类别已存在');draft.categories.push({id:nextId(draft),org,name:v[0]});
        }
        if(kind==='product'){
          check(draft.categories.some(c=>c.org===org&&c.name===v[0]),'样品类别不存在');check(v[1]&&v[2],'样品名称和规格不能为空');check(!draft.products.some(p=>p.org===org&&p.name===v[1]),'样品名称已存在');
          if(org==='borchers')check(sampleWeightGrams({spec:v[2]})!==null,'请填写单份重量规格，如 100 g / 瓶或 1 kg / 份');
          draft.products.push({id:nextId(draft),org,category:v[0],name:v[1],spec:v[2],description:'用于应用测试的演示样品。',tone:'sage'});
        }
        if(kind==='dealer'){
          check(v[0]&&v[1],'经销商名称和代码不能为空');check(/^1\d{10}$/.test(v[2]),'手机号格式不正确');check(draft.staff.some(s=>s.code===v[4]&&s.name===v[3]),'销售姓名与员工代码不匹配');check(!draft.dealers.some(d=>d.org===org&&d.code===v[1]),'经销商代码已存在');
          draft.dealers.push({id:nextId(draft),org,name:v[0],code:v[1],mobile:v[2],staff_code:v[4]});
        }
        if(kind==='stock'){
          const warehouse=draft.warehouses.find(w=>w.org===org&&w.name===v[0]),p=draft.products.find(p=>p.org===org&&p.name===v[1]);check(warehouse&&p,'仓库或样品不存在');
          const old=draft.stock.find(s=>s.org===org&&s.warehouseId===warehouse.id&&s.sampleId===p.id);
          const amount=Number(v[2]);stockValues(amount,0,v[3]||0);
          if(old){
            if(org==='westex')return;
            restock(draft,old.id,amount);old.location=v[4]||old.location;
          }else{
            const stock={id:nextId(draft),org,sampleId:p.id,warehouseId:warehouse.id,location:v[4]||'',...stockValues(amount,0,v[3]||0)};draft.stock.push(stock);draft.stockLogs.unshift({id:nextId(draft),stockId:stock.id,qty:amount,label:'库存导入',at:stamp()});
          }
        }
      }catch(e){throw new Error('第 '+(index+2)+' 行：'+e.message);}
    });
    Object.assign(state,draft);
  }
  function setAllocationField(state,priority,type) {
    check([1,2].includes(Number(priority))&&['省份','样品类别','样品名称','行业'].includes(type),'分配字段无效');
    state.westexRules=state.westexRules.filter(r=>r.priority!==Number(priority));
    state.westexFields ||= {};state.westexFields[priority]=type;
  }
  function seed() {
    const s = {version:1,sequence:1200,companies:['澄川新材料（演示）','星禾涂料（演示）'],defaults:{borchers:'BYG03',westex:'WX01'},staff:[
      {id:1,name:'王琳',code:'BYG03',department:'华东销售',email:'wanglin@example.com'},
      {id:2,name:'陈敏',code:'BYG01',department:'业务管理',email:'chenmin@example.com'},
      {id:3,name:'刘涛',code:'BYG02',department:'技术支持',email:'liutao@example.com'},
      {id:4,name:'赵宁',code:'BYG04',department:'华南销售',email:'zhaoning@example.com'}
    ],rules:[{id:1,org:'borchers',staffId:1,staff_code:'BYG03',A:2,B:3},{id:2,org:'borchers',staffId:4,staff_code:'BYG04',A:2,B:3}],
    dealers:[{id:1,org:'borchers',name:'华东材料贸易（演示）',code:'DL001',mobile:'13800000001',staff_code:'BYG03'},{id:2,org:'borchers',name:'华南涂料技术（演示）',code:'DL002',mobile:'13800000002',staff_code:'BYG04'}],
    sources:[{id:1,org:'borchers',name:'客户新项目',enabled:true},{id:2,org:'borchers',name:'现有配方优化',enabled:true},{id:3,org:'borchers',name:'展会跟进',enabled:true},{id:4,org:'borchers',name:'历史项目',enabled:false}],
    categories:[{id:1,org:'borchers',name:'润湿分散剂'},{id:2,org:'borchers',name:'流平与表面助剂'},{id:3,org:'borchers',name:'消泡剂'},{id:4,org:'westex',name:'阻燃面料'}],
    products:[
      {id:1,org:'borchers',name:'Dispersant 01',category:'润湿分散剂',spec:'100 g / 瓶',description:'用于探索颜料分散与体系稳定性的演示样品。',tone:'sage'},
      {id:2,org:'borchers',name:'Dispersant 02',category:'润湿分散剂',spec:'100 g / 瓶',description:'面向不同配方条件的润湿分散演示样品。',tone:'blue'},
      {id:3,org:'borchers',name:'Surface 01',category:'流平与表面助剂',spec:'100 g / 瓶',description:'用于评估涂膜流平与表面表现的演示样品。',tone:'rose'},
      {id:4,org:'borchers',name:'Surface 02',category:'流平与表面助剂',spec:'100 g / 瓶',description:'用于配方比较与应用测试的表面助剂演示样品。',tone:'sand'},
      {id:5,org:'borchers',name:'Defoamer 01',category:'消泡剂',spec:'100 g / 瓶',description:'用于观察配方消泡表现的演示样品。',tone:'blue'},
      {id:6,org:'borchers',name:'Defoamer 02',category:'消泡剂',spec:'100 g / 瓶',description:'用于实验室小试与配方比较的演示样品。',tone:'sage'},
      {id:7,org:'westex',name:'阻燃面料 A',category:'阻燃面料',spec:'1 m / 份',description:'用于面料手感与颜色评估的演示样品。',tone:'blue'},
      {id:8,org:'westex',name:'阻燃面料 B',category:'阻燃面料',spec:'1 m / 份',description:'用于服装开发与选材的演示样品。',tone:'sand'}
    ],warehouses:[{id:1,org:'borchers',name:'上海样品仓'},{id:2,org:'borchers',name:'广州样品仓'},{id:3,org:'westex',name:'面料样品仓'}],stock:[],stockLogs:[],applications:[],deliveries:[],westexRules:[{id:1,priority:1,type:'省份',value:'上海市',staffId:1},{id:2,priority:2,type:'样品类别',value:'阻燃面料',staffId:4}]};
    s.products.forEach(p => s.stock.push({id:p.id,org:p.org,sampleId:p.id,warehouseId:p.org==='westex'?3:1,available:p.id===5?8:100+p.id*12,sent:0,location:'A-'+String(p.id).padStart(2,'0'),threshold:20}));
    s.stock.push({id:20,org:'borchers',sampleId:1,warehouseId:2,available:62,sent:0,location:'B-01',threshold:15});
    const base={member_name:'林晓',member_mobile:'13800000000',company:'澄川新材料（演示）',apply_user_name:'林晓',province:'上海市',city:'浦东新区',address:'示例路 100 号研发中心',staff_code:'BYG03',dealer_code:'DL001',project_source:'客户新项目',industry:'能源',fabric_color:'藏蓝'};
    const add=(p,qty,spark,source=1,fields={})=>createApplications(s,'borchers',{...base,...fields},[{sampleId:p,qty,spark}],source)[0];
    const a1=add(1,3,'OP-202601209');
    a1.remark='用于水性配方小试，请分装寄送。';
    const a2=add(3,2,'',2,{member_name:'周悦',company:'星禾涂料（演示）',apply_user_name:'周悦'});
    a2.remark='请随样品提供产品说明书。';
    const a3=add(2,4,'OP-202601186',3); review(s,a3.id,{role:'R',staffId:1},true);
    const a4=add(5,2,''); review(s,a4.id,{role:'R',staffId:1},true);
    const a5=add(4,3,''); review(s,a5.id,{role:'R',staffId:1},true); review(s,a5.id,{role:'B',staffId:3},true);
    const a6=add(6,5,'OP-202601120'); review(s,a6.id,{role:'R',staffId:1},true); review(s,a6.id,{role:'A',staffId:2},true);
    const a7=add(1,4,''); adminReview(s,[a7.id],true); ship(s,deliveryFor(s,a7).id,1,2,'DEMO-SF20261209001','首批寄样');
    const a8=add(3,2,'OP-202601101'); review(s,a8.id,{role:'R',staffId:1},true); review(s,a8.id,{role:'A',staffId:2},true); ship(s,deliveryFor(s,a8).id,3,2,'DEMO-SF20261209002','样品已寄出');
    const a9=add(2,2,''); review(s,a9.id,{role:'R',staffId:1},false);
    createApplications(s,'westex',{...base,project_source:'',staff_code:'',dealer_code:''},[{sampleId:7,qty:3,spark:''}]);
    s.applications.sort((a,b)=>[1,6,7,8,2,3].indexOf(a.status)-[1,6,7,8,2,3].indexOf(b.status)||b.id-a.id);
    s.applications.forEach((a,i)=>{a.created=new Date(Date.UTC(2026,11,9,2,30)-i*2400000).toISOString();a.events.forEach((e,j)=>{e.at=new Date(new Date(a.created).getTime()+j*120000).toISOString();});});
    s.applications.forEach(a=>{if(a.status===2)a.approvedAt=a.events.find(e=>['A 审核通过','后台审核通过','自动审核通过'].includes(e.label))?.at||a.created;});
    (s.notifications||[]).forEach(n=>{n.created=get(s.applications,n.applyId).created;});
    return migrate(s);
  }
  const api={REMARK_WEIGHT_GRAMS,importRemarkError,IMPORT_CALC_HEADERS,SPARK_ERROR,validSpark,validateSpark,sampleWeightGrams,applicationWeightGrams,needsABAfterAdmin,previousReviewer,validatePendingImports,ENTITY_HEADERS,importEntities,setAllocationField,REGIONS,NOTICE_STATUS,migrate,notificationList,roleNotifications,reviewNotice,validateRegion,shipMany,editDeliveryAddress,stockValues,importIdentity,validateImports,editImport,importErrors,STATUS,SOURCES,CSV_HEADERS,IMPORT_HEADERS,seed,copy,get,staff,hasSpark,rulesFor,stage,reviewers,eligible,deliveryFor,westexRecipient,createApplications,review,adminReview,editApplication,ship,restock,parseCSV,importRows,nextId};
  if(typeof module !== 'undefined' && module.exports) module.exports=api;
  else root.SampleDemo=api;
})(typeof window === 'undefined' ? globalThis : window);
