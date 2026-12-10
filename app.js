/* 错题本 Web App
 * 数据层：默认 localStorage（保留图片 dataURL），抽象为 Store 接口。
 * 云同步：CloudAdapter 预留，未来开通 WorkBuddy 云服务后接入即可无缝切换。
 */
(function () {
  'use strict';

  var SUBJECTS = ['语文','数学','英语','物理','化学','生物','政治','历史','地理'];
  var DIFFICULTIES = ['基础','中等','较难'];
  var ERROR_TYPES = ['概念不清','计算失误','审题偏差','粗心马虎','方法不会'];
  var MASTERY = { unmastered:'未掌握', reviewing:'巩固中', mastered:'已掌握' };
  var STORAGE_KEY = 'cuoti-web-v1';
  var OCR_KEY_STORAGE = 'cuoti-ocrspace-key';   // 用户自填的云端OCR key（仅存本机）
  var OCR_CONSENT_STORAGE = 'cuoti-cloud-ocr-consent';
  var OCRSPACE_DEFAULT_KEY = 'helloworld';     // 官方公共测试key（有速率限制，仅测试用）
  var BANK_URL = 'questions.json';             // 公共题库（只读，不含学生数据）
  // 视觉大模型：经腾讯云云函数代理（Key 藏服务端，学生端零配置，页面不接触 Key）。
  // 代理地址：https://1489831703-6i0co46ws5.ap-guangzhou.tencentscf.com
  var VISION_ENDPOINT = 'https://1489831703-6i0co46ws5.ap-guangzhou.tencentscf.com';
  var VISION_PROXY_TOKEN = 'cuoti-vision-2026'; // 代理共享口令（非密钥，仅挡随意扫接口的陌生人，与云函数一致）
  var VISION_MODELS = ['Qwen/Qwen3-VL-8B-Instruct', 'Qwen/Qwen3-VL-30B-A3B-Instruct'];
  var VISION_CONSENT_STORAGE = 'cuoti-vision-consent';
  // 题中图形保真：裁剪参数（控制 localStorage 体积）
  var FIG_MAX_SIDE = 720;          // 单个图形最长边像素
  var FIG_TARGET_KB = 120;         // 单个图形目标体积
  var FIG_PAD_X = 0.035, FIG_PAD_Y = 0.05; // 裁剪框四周留白（占图片宽/高比例）
  // 学科与年级（人教版）自动识别
  var SUBJECTS_MAIN = ['语文','数学','英语','物理','化学','生物','地理'];
  var GRADES = ['初一','初二','初三'];
  var GRADE_TERMS = ['上册','下册'];

  /* ============ 自动识别：学科 + 人教版年级（纯本机规则，不联网、不上传） ============ */
  /* 词库按人教版（PEP / 统编版）初中教材分册：'初一上'=七年级上册、'初二下'=八年级下册……
     每个分册两组词：s=该册独有知识点/篇目（强信号，计 2 分）；w=本学科常见主题词（弱信号，计 1 分）。
     判定为「就近取最强分册」，个别学校教学进度/版本差异会导致偏差，因此结果一律允许手动改。 */
  var GRADE_LEX = {
    '数学': {
      '初一上': { s:'有理数|相反数|绝对值|数轴|科学记数法|有理数的加减|有理数的乘除|乘方|单项式|多项式|合并同类项|去括号|一元一次方程|移项|去分母|几何图形初步|射线|线段|余角|补角|角的比较|展开图|正方体', w:'正数|负数|整数|分数|整式|方程|角|绝对值' },
      '初一下': { s:'对顶角|邻补角|垂线|平行线|内错角|同位角|同旁内角|命题与证明|平移|实数|算术平方根|平方根|立方根|无理数|平面直角坐标系|象限|二元一次方程组|代入消元|加减消元|不等式|一元一次不等式|解集|频数|直方图|散点图', w:'坐标|不等式组|方程组|平行|垂直' },
      '初二上': { s:'三角形的边|三角形的高|三角形的中线|角平分线|多边形内角和|全等三角形|全等|SSS|SAS|ASA|AAS|HL|等腰三角形|等边三角形|三线合一|轴对称|垂直平分线|含30|同底数幂|幂的乘方|积的乘方|整式的乘法|平方差公式|完全平方公式|因式分解|提公因式|分式|分式方程|增根|最简公分母|零指数幂|负整数指数幂', w:'三角形|全等|分式|因式分解|对称' },
      '初二下': { s:'二次根式|最简二次根式|勾股定理|逆定理|平行四边形|矩形|菱形|正方形|三角形中位线|一次函数|正比例函数|待定系数法|加权平均数|中位数|众数|方差|标准差|数据的分析', w:'函数|图象|四边形|平均数' },
      '初三上': { s:'一元二次方程|配方法|求根公式|判别式|根与系数的关系|韦达|二次函数|抛物线|对称轴|顶点坐标|最大利润|中心对称|旋转|圆心角|垂径定理|圆周角|切线|弧长|扇形|圆锥侧面积|正多边形与圆|概率初步|频率估计概率|树状图|列表法', w:'圆|概率|二次|旋转' },
      '初三下': { s:'反比例函数|相似三角形|相似比|位似|比例线段|黄金分割|锐角三角函数|解直角三角形|仰角|俯角|三视图|主视图|左视图|俯视图|投影|盲区', w:'相似|三角函数|视图' }
    },
    '语文': {
      '初一上': { s:'春|济南的冬天|雨的四季|观沧海|天净沙·秋思|咏雪|陈太丘与友期行|世说新语|从百草园到三味书屋|阿长与|再塑生命的人|论语十二章|诫子书|狼|朝花夕拾|西游记|皇帝的新装|天上的街市|寓言四则', w:'散文|记叙文|修辞|比喻' },
      '初一下': { s:'邓稼先|说和做|回忆鲁迅先生|黄河颂|老山界|骆驼祥子|海底两万里|钢铁是怎样|孙权劝学|木兰诗|卖油翁|驿路梨花|带上眼睛去看沙漠|陋室铭|爱莲说|登飞来峰|游山西村|己亥杂诗|活板|太空一日', w:'说明文|人物形象|文言' },
      '初二上': { s:'消息二则|首届诺贝尔奖|背影|白杨礼赞|中国石拱桥|苏州园林|蝉|孟子三章|愚公移山|周亚夫军细柳|庭中有奇树|春望|使至塞上|渡荆门送别|饮酒其五|记承天寺夜游|答谢中书书|三峡|红星照耀中国|昆虫记|浣溪沙|富贵不能淫', w:'新闻|传记|写景|托物言志' },
      '初二下': { s:'社戏|回延安|安塞腰鼓|桃花源记|小石潭记|核舟记|北冥就有鱼|大道之行|石壕吏|茅屋为秋风所破歌|卖炭翁|庄子二则|礼记二则|马说|最后一次讲演|钢铁是怎样炼成的|傅雷家书|关雎|蒹葭|式微|送杜少府', w:'游记|古诗文|演讲' },
      '初三上': { s:'沁园春·雪|我爱这土地|乡愁|你是人间的四月天|我看|敬业与乐业|就英法联军远征中国|论教养|岳阳楼记|醉翁亭记|湖心亭看雪|行路难|酬乐天扬州初逢席上见赠|水调歌头|智取生辰纲|三顾茅庐|刘姥姥进大观园|故乡|我的叔叔于勒|孤独之旅', w:'议论文|论据|论证|小说' },
      '初三下': { s:'祖国啊我亲爱的祖国|梅岭三章|断章|风雨吟|鱼我所欲也|唐雎不辱使命|送东阳马生序|曹刿论战|邹忌讽齐王纳谏|出师表|十五从军征|白雪歌送武判官归京|南乡子|过零丁洋|山坡羊|临江仙|变色龙|简·爱|儒林外史|屈原', w:'驳论文|古典小说|戏剧' }
    },
    '英语': {
      '初一上': { s:'be动词|this is|these are|名词所有格|第三人称单数|一般现在时|可数名词复数|What time|How much|How many|There is|情态动词can', w:'一般现在|物主代词|疑问词' },
      '初一下': { s:'现在进行时|would like|There be|祈使句|情态动词 must|现在分词|频率副词|usually|already', w:'现在进行|能力|问路' },
      '初二上': { s:'一般将来时|will be going to|if 引导|形容词比较级|最高级|as...as|could you|动词不定式|动名词|because of', w:'比较级|将来时|不定式' },
      '初二下': { s:'一般过去时|不规则动词|现在完成时|since|for|already|yet|情态动词 should|反意疑问|so that|结果状语', w:'过去时|完成时|情态动词' },
      '初三上': { s:'宾语从句|定语从句|被动语态|过去进行时|used to|情态动词表推测|must be|感叹句|现在完成时的被动|短语动词', w:'从句|被动|完成时' },
      '初三下': { s:'定语从句|who whom which that|构词法|虚拟语气|间接引语|由 that 引导', w:'从句|语态|语法综合' }
    },
    '物理': {
      '初二上': { s:'机械运动|参照物|匀速直线|速度公式|声现象|音调|响度|音色|超声波|次声波|熔化|凝固|汽化|蒸发|沸腾|液化|升华|凝华|晶体|沸点|光的直线传播|光的反射|反射定律|平面镜成像|光的折射|色散|凸透镜|凹透镜|焦距|会聚|实像|虚像|照相机|投影仪|放大镜|质量与密度|天平|量筒', w:'速度|物态|光|透镜|密度' },
      '初二下': { s:'力的示意图|弹力|重力|g=9.8|摩擦力|牛顿第一定律|惯性|二力平衡|压强|p=F|液体压强|大气压|托里拆利|流体压强|流速|浮力|阿基米德|漂浮|悬浮|下沉|杠杆|力臂|滑轮组|机械效率|功|功率|动能|重力势能|机械能', w:'力|压强|浮力|功|机械' },
      '初三上': { s:'分子动理论|扩散现象|内能|热传递|比热容|Q=cm|热值|四冲程|热机效率|摩擦起电|电荷|电流|电压|电阻|滑动变阻器|串联|并联|欧姆定律|电功|电能表|电功率|额定功率|焦耳定律|测量小灯泡', w:'电流|电压|电阻|电功率|内能' },
      '初三下': { s:'家庭电路|三线|空气开关|试电笔|磁场|磁感线|电磁铁|通电导体受力|电磁感应|发电机|电动机|电磁波|光纤通信|核能|太阳能|能源与可持续发展', w:'电与磁|信息|能源' }
    },
    '化学': {
      '初三上': { s:'空气的成分|氧气性质|测定空气中氧气|高锰酸钾|催化剂|分子|原子|离子|元素|元素周期表|原子结构示意图|化合价|化学式|相对分子质量|质量守恒定律|化学方程式|配平|碳的单质|金刚石|石墨|一氧化碳|二氧化碳制取|燃烧条件|灭火原理|化石燃料', w:'物质|反应|元素|化学式' },
      '初三下': { s:'金属材料|合金|金属活动性顺序|置换反应|铁的锈蚀|溶液|溶质|溶解度曲线|结晶|乳化|溶质质量分数|酸|盐酸|硫酸|碱|氢氧化钠|pH|石蕊|酚酞|中和反应|盐|复分解反应|化肥|有机物|蛋白质|合成材料|环境污染', w:'溶液|酸碱盐|沉淀|气体' }
    },
    '生物': {
      '初一上': { s:'生物的特征|生物圈|生态系统|食物链|食物网|显微镜|目镜|物镜|细胞壁|细胞膜|叶绿体|线粒体|细胞分裂|细胞分化|组织|器官|系统|光合作用|呼吸作用|蒸腾作用|气孔|根吸水|花的结构|传粉|受精|果实和种子', w:'细胞|生物|生态|植物' },
      '初一下': { s:'消化|消化酶|小肠|吸收|血液循环|心脏|肺泡|吸气|呼气|肾单位|尿液形成|维生素缺乏|青春期|激素|神经系统|反射弧', w:'人体|营养|呼吸|循环' },
      '初二上': { s:'动物的运动|骨|关节|骨骼肌|先天性行为|学习行为|社会行为|细菌|真菌|病毒|抗生素|发酵|食品保存|生物多样性|分类单位|界门纲目科属种', w:'动物|微生物|分类' },
      '初二下': { s:'生殖和发育|不完全变态|完全变态|两栖|扦插|嫁接|基因|DNA|染色体|显性|隐性|相对性状|变异|杂交育种|自然选择|生物进化|传染病|病原体|抗原|抗体|免疫|疫苗|健康生活方式', w:'遗传|变异|免疫|进化' }
    },
    '地理': {
      '初一上': { s:'经线|纬线|经度|纬度|本初子午线|赤道|地球自转|时差|地球公转|四季更替|五带|比例尺|等高线|方向|大洲|大洋|太平洋|板块|火山地震|天气与气候|气温|降水|气候类型|热带雨林|人口增长|聚落|人种|语言宗教|发达国家|发展中国家', w:'地图|地球|经纬' },
      '初一下': { s:'亚洲|东南亚|印度|俄罗斯|日本|澳大利亚|巴西|美国|中东|撒哈拉以南非洲|欧洲西部|极地地区|南亚|西亚', w:'国家|地区|资源' },
      '初二上': { s:'疆域|省级行政区|简称|黑河|腾冲|民族分布|地形|地势|三级阶梯|季风|气候复杂多样|长江|黄河|地上河|凌汛|自然资源|耕地|草地|水资源|南水北调|农业|工业|铁路干线|交通运输', w:'中国|地形|河流|资源' },
      '初二下': { s:'四大地理区域|北方地区|南方地区|西北地区|青藏地区|东北三省|黄土高原|长江三角洲|香港|澳门|台湾|新疆|西藏|生态环境建设|区域的可持续发展', w:'地区|区域|差异' }
    }
  };
  /* 学科级弱信号（不含年级信息），用于分册词库命中太少时兜底判学科 */
  var SUBJ_EXTRA = {
    '语文': '选择下列|加点字|注音|字形|词语|病句|修改病句|修辞|近义词|反义词|标点|文学常识|名著|阅读理解|赏析|翻译下列|默写|作文|材料|作者|中心|段落|句子',
    '数学': '计算|化简|求值|解方程|解不等式|已知|则下列|求证|证明|如图|面积|体积|周长|周长|坐标|函数|概率|取值范围|填空|解得',
    '英语': '单词|短语|语法|选择填空|完形填空|书面表达|阅读理解|词汇|翻译|下列各题|选出|fill|choose',
    '物理': '小球|物块|木块|光滑|水平面|斜面|电路|灯泡|电流表|电压表|滑动变阻器|匀速|竖直|溢水杯|杠杆平衡|弹簧测力计',
    '化学': '下列物质|下列说法|生成|沉淀|气泡|溶液|固体|滤液|滤渣|实验装置|试管|灼烧|足量|适量|恰好完全反应',
    '生物': '下列有关|叙述正确的是|推测|下列叙述|生物|细胞|器官|结构|功能|适应|生态',
    '地理': '读图回答|据图|说出|简述|该地区|该地|分布|气候|地形|河流|纬度|地形区|省区|国家'
  };

  // 匹配前把书名号、引号、顿号等标点去掉：题干常写成「《岳阳楼记》」而词库是「岳阳楼记」
  function normForLex(t) {
    return String(t == null ? '' : t)
      .replace(/[《》〈〉“”‘’\'\u201c\u201d【】\[\]()（）｛｝{}、，。；：？！,…・·・\-—~＿\s]/g, '')
      .replace(/\./g, '');
  }
  function lexTerms(str) { return String(str || '').split('|').filter(Boolean); }

  // 预先把词库归一化（只做一次），匹配时对文本同样归一化
  var LEX_N = (function () {
    var out = {};
    for (var subj in GRADE_LEX) {
      out[subj] = {};
      for (var key in GRADE_LEX[subj]) {
        out[subj][key] = {
          s: lexTerms(GRADE_LEX[subj][key].s).map(normForLex).filter(Boolean),
          w: lexTerms(GRADE_LEX[subj][key].w).map(normForLex).filter(Boolean)
        };
      }
    }
    return out;
  })();
  var EXTRA_N = (function () {
    var out = {};
    for (var k in SUBJ_EXTRA) out[k] = lexTerms(SUBJ_EXTRA[k]).map(normForLex).filter(Boolean);
    return out;
  })();

  /* 英文题干里没有中文单元词，按句子形态补强信号（权重 2 = 该册典型语法） */
  var EN_SHAPE = [
    { key: '初二上', w: 2, tag: '语法：一般将来时与比较级', re: /\b(will|going to|won\u2019t|won't)\b|\bmore\s+\w+\s+than\b|\b\w(er|ier)\s+than\b|\bthe\s+most\b/i },
    { key: '初二下', w: 2, tag: '语法：一般过去时与现在完成时', re: /\b(yesterday|last\s+(week|month|year|summer|winter|Sunday)|\d+\s+days\s+ago|ago)\b|\b(has|have)\s+(been|gone|seen|done|lived|learned|studied|known|collected|written)\b/i },
    { key: '初三上', w: 2, tag: '语法：定语从句', re: /\b(which|who|whom|whose)\b[\s\w'’]*\b(is|are|was|were|can|do|does|did|\w+ed\b)/i },
    { key: '初三上', w: 2, tag: '语法：被动语态', re: /\b(is|are|was|were|be|been)\s+(done|made|built|taken|given|held|written|invented|used|called|named|seen)\b/i },
    { key: '初三上', w: 2, tag: '语法：情态动词推测与 used to', re: /\bmust\s+(be|have)\b|\bcould\s+be\b|\bused\s+to\b/i },
    { key: '初三上', w: 2, tag: '语法：定语从句', re: /\b([A-D]|[a-d])[.)）]?\s*(who|which|whom|whose)\b/i },
    { key: '初三上', w: 2, tag: '语法：情态动词推测表', re: /\b(that|which|who)\b[\s\w'’]{0,40}\b(must|can\u2019t|cannot|might)\b/i },
    { key: '初一上', w: 1, tag: '语法：be动词与物主代词', re: /\b(am|is|are)\b.*\b(my|your|his|her|this|these|that|those)\b/i }
  ];

  function lexHit(text, terms, weight) {
    var score = 0, hits = [];
    for (var i = 0; i < terms.length; i++) {
      var t = terms[i];
      if (t && text.indexOf(t) >= 0) { score += weight; if (hits.indexOf(t) < 0) hits.push(t); }
    }
    return { score: score, hits: hits };
  }

  /* 学科 + 分册 判定。返回：
     { subject, subjectConf, subjectScore, subjectHits,
       grade, term, gradeConf, gradeScore, gradeHits, points } */
  function classifyQuestion(text, forceSubject) {
    var raw = String(text || '');
    var res = { subject:'', subjectConf:'low', subjectScore:0, subjectHits:[], strongHits:[],
                grade:'', term:'', gradeConf:'low', gradeScore:0, gradeHits:[], points:[] };
    var norm = normForLex(raw);
    var cjkCount = (raw.match(/[\u4e00-\u9fa5]/g) || []).length;
    if (!norm.length || (!cjkCount && norm.replace(/[A-Za-z]/g,'').length < 2 && raw.replace(/[\s]/g,'').length < 8)) return res;

    var subjects = Object.keys(LEX_N);
    var scores = {}, hitsMap = {}, strongMap = {};
    var i, k, bestSubject = '', bestScore = 0, second = 0;

    // 1) 结构性强信号
    var letters = (raw.match(/[A-Za-z]/g) || []).length;
    var total = letters + cjkCount;
    var mathSym = (raw.match(/[=×÷√∠△∥⊥π°²³]/g) || []).length;
    if (total >= 6 && letters / total > 0.55) { scores['英语'] = (scores['英语']||0) + 3; hitsMap['英语'] = ['英文题干']; }
    else if (total >= 10 && letters / total > 0.28) { scores['英语'] = (scores['英语']||0) + 1; }
    if (!scores['数学'] && mathSym >= 3) { scores['数学'] = (scores['数学']||0) + 2; hitsMap['数学'] = ['数学符号']; }

    // 2) 分册词库命中（学科总分 = 各册强命中 + 至多 2 分弱命中）
    var perSubjectTerm = {};
    for (i = 0; i < subjects.length; i++) {
      var subj = subjects[i];
      var book = LEX_N[subj], bookScores = {}, subjTotal = 0, subjHits = [], subjStrong = [];
      for (k in book) {
        var hs = lexHit(norm, book[k].s, 2);
        var hw = lexHit(norm, book[k].w, 1);
        bookScores[k] = { score: hs.score + hw.score, strong: hs.hits, hits: hs.hits.concat(hw.hits) };
        subjTotal += hs.score + Math.min(hw.score, 2);
        subjHits = subjHits.concat(hs.hits, hw.hits);
        subjStrong = subjStrong.concat(hs.hits);
      }
      // 英文形态信号：直接给对应分册加分
      if (subj === '英语' && letters / Math.max(1, total) > 0.2) {
        for (var e = 0; e < EN_SHAPE.length; e++) {
          if (EN_SHAPE[e].re.test(raw)) {
            if (EN_SHAPE[e].tag && subjStrong.indexOf(EN_SHAPE[e].tag) < 0) subjStrong.push(EN_SHAPE[e].tag);
            var bk = EN_SHAPE[e].key;
            if (!bookScores[bk]) bookScores[bk] = { score: 0, strong: [], hits: [] };
            bookScores[bk].score += EN_SHAPE[e].w;
            subjTotal += EN_SHAPE[e].w;
          }
        }
      }
      scores[subj] = (scores[subj] || 0) + subjTotal;
      hitsMap[subj] = (hitsMap[subj] || []).concat(subjHits);
      strongMap[subj] = (strongMap[subj] || []).concat(subjStrong);
      perSubjectTerm[subj] = bookScores;
    }
    // 3) 学科级弱信号
    for (k in EXTRA_N) {
      var ex = lexHit(norm, EXTRA_N[k], 1);
      if (ex.score) scores[k] = (scores[k] || 0) + Math.min(ex.score, 3);
    }
    for (i = 0; i < subjects.length; i++) {
      var v = scores[subjects[i]] || 0;
      if (v > bestScore) { second = bestScore; bestScore = v; bestSubject = subjects[i]; }
      else if (v > second) second = v;
    }
    res.subject = forceSubject || (bestScore >= 1 ? bestSubject : '');
    if (res.subject) {
      res.subjectConf = (bestScore >= 5 || (bestScore >= 2 && bestScore >= second * 2)) ? 'high'
                        : (bestScore >= 3 ? 'mid' : 'low');
      res.subjectScore = bestScore;
      res.subjectHits = (hitsMap[res.subject] || []).slice(0, 6);
      res.strongHits = (strongMap[res.subject] || []).slice(0, 6);
    }

    // 4) 分册（年级 + 上下册）判定
    var grade = '', term = '', gScore = 0, gHits = [];
    if (res.subject && perSubjectTerm[res.subject]) {
      var bs = perSubjectTerm[res.subject], bk2, best = null, sec = 0;
      for (bk2 in bs) {
        var o = bs[bk2];
        if (!best || o.score > best.score) { if (best) sec = best.score; best = { key: bk2, score: o.score, strong: o.strong, hits: o.hits }; }
        else if (o.score > sec) sec = o.score;
      }
      if (best && best.score >= 2) {
        grade = best.key.slice(0, 2); term = best.key.slice(2) === '下' ? '下册' : '上册';
        gScore = best.score; gHits = (best.strong && best.strong.length) ? best.strong : best.hits;
        res.gradeConf = (gScore >= 4 || (gScore >= 2 && gScore >= sec * 2)) ? 'high' : 'mid';
      } else if (res.subject === '化学') {   // 初中化学全在九年级（人教版）
        grade = '初三'; term = ''; gScore = 1; res.gradeConf = 'mid';
      } else if (best && best.score === 1) {
        grade = best.key.slice(0, 2); term = best.key.slice(2) === '下' ? '下册' : '上册';
        gScore = 1; gHits = best.hits; res.gradeConf = 'low';
      }
    }
    res.grade = grade; res.term = term; res.gradeScore = gScore;
    res.gradeHits = gHits.slice(0, 6);

    // 建议知识点标签：只取强命中的单元词，避免把主题词当知识点；英文/符号信号不进标签
    var pts = [];
    res.gradeHits.concat(res.strongHits).forEach(function (t) {
      var show = t;
      if (!t || t === '英文题干' || t === '数学符号' || show.length < 2 || show.length > 14) return;
      if (/^[a-z]/.test(show) && show.indexOf('语法：') !== 0) return;   // 跳过 since/who 之类的英文词
      if (pts.indexOf(show) < 0) pts.push(show);
    });
    res.points = pts.slice(0, 4);
    return res;
  }

  /* ============ 数据层 ============ */
  var Store = {
    _read: function () {
      try {
        var raw = localStorage.getItem(STORAGE_KEY);
        var arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr : [];
      } catch (e) { return []; }
    },
    _write: function (items) {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(items)); return true; }
      catch (e) { App.toast('存储空间不足，请删除部分带图错题'); return false; }
    },
    list: function () { return this._read().sort(function(a,b){ return (b.updatedAt||0)-(a.updatedAt||0); }); },
    get: function (id) {
      var all = this._read();
      for (var i=0;i<all.length;i++){ if (String(all[i].id)===String(id)) return all[i]; }
      return null;
    },
    create: function (data) {
      var items = this._read();
      var now = Date.now();
      data.id = String(now) + '-' + Math.floor(Math.random()*10000);
      data.createdAt = now; data.updatedAt = now;
      items.unshift(data);
      this._write(items); return data;
    },
    update: function (id, patch) {
      var items = this._read();
      for (var i=0;i<items.length;i++){
        if (String(items[i].id)===String(id)) {
          items[i] = Object.assign({}, items[i], patch, {updatedAt:Date.now()});
          this._write(items); return items[i];
        }
      }
      return null;
    },
    remove: function (id) {
      var items = this._read().filter(function(x){ return String(x.id)!==String(id); });
      this._write(items);
    },
    replaceAll: function (items) { this._write(items); },
    count: function () { return this._read().length; }
  };

  /* 云同步适配器（预留）：开通云服务后，把 Store 的方法替换为 cloud.database 调用即可。
     页面层只调用 Store.list/create/update/remove，不感知底层是本地还是云。 */
  var CloudAdapter = {
    enabled: false,
    cloud: null,
    init: function (publicConfig) {
      /* if (window.WorkBuddyCloud) {
        this.cloud = WorkBuddyCloud.createWorkBuddyCloud({
          endpoint: publicConfig.endpoint,
          oauthRelayBaseUrl: publicConfig.oauthRelayBaseUrl,
          publishableKey: publicConfig.publishableKey
        });
        this.enabled = true;
      } */
    }
  };

  /* ============ 应用 ============ */
  var App = {
    editingId: '',
    currentImage: '',
    selectedSubject: '', selectedGrade: '', selectedTerm: '',
    classifyLocked: false, classifyHint: '',
    quizQueue: [], quizIndex: 0, quizShowAnswer: false, quizResult:{mastered:0,again:0},

    init: function () {
      this.fillSelect('f-diff-filter', DIFFICULTIES, '全部难度');
      this.fillSelect('f-error', ERROR_TYPES, '全部错因');
      this.fillSelect('f-errtype', ERROR_TYPES);
      this.fillSelect('bank-subject', SUBJECTS, '全部学科');
      this.fillSelect('f-subj-filter', SUBJECTS_MAIN, '全部学科');
      this.fillSelect('f-grade-filter', GRADES, '全部年级');
      this.initClassify();
      var savedKey = localStorage.getItem(OCR_KEY_STORAGE) || '';
      var keyInput = document.getElementById('ocr-key');
      if (keyInput) keyInput.value = savedKey;
      this.renderList();
      this.loadBank();
      this.loadFromQuery();
    },

    fillSelect: function (id, options, allLabel) {
      var el = document.getElementById(id);
      if (!el) return;
      el.innerHTML = '';
      if (allLabel) {
        var o0 = document.createElement('option'); o0.value=''; o0.textContent=allLabel; el.appendChild(o0);
      }
      options.forEach(function (op) {
        var o = document.createElement('option');
        o.value = op; o.textContent = op; el.appendChild(o);
      });
    },

    go: function (page) {
      var pages = ['home','add','review','stats','bank'];
      pages.forEach(function(p){ var el=document.getElementById('page-'+p); if(el) el.classList.toggle('on', p===page); });
      ['home','add','review','stats'].forEach(function(p){ var el=document.getElementById('tab-'+p); if(el) el.classList.toggle('on', p===page); });
      window.scrollTo(0,0);
      if (page==='home') this.renderList();
      if (page==='stats') this.renderStats();
      if (page==='review') this.renderReview();
      if (page==='bank') this.renderBank();
      if (page==='add' && !this.editingId) this.resetForm();
    },

    toast: function (msg) {
      var t = document.getElementById('toast');
      t.textContent = msg; t.classList.remove('hidden');
      clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(function(){ t.classList.add('hidden'); }, 2200);
    },

    /* ---------- 列表 ---------- */
    renderList: function () {
      var keyword = (document.getElementById('f-keyword')||{}).value || '';
      var diffFilter = (document.getElementById('f-diff-filter')||{}).value || '';
      var error = (document.getElementById('f-error')||{}).value || '';
      var subjFilter = (document.getElementById('f-subj-filter')||{}).value || '';
      var gradeFilter = (document.getElementById('f-grade-filter')||{}).value || '';
      keyword = keyword.trim().toLowerCase();

      var items = Store.list().filter(function(it){
        if (diffFilter && it.difficulty!==diffFilter) return false;
        if (error && it.errorType!==error) return false;
        if (subjFilter && it.subject!==subjFilter) return false;
        if (gradeFilter && it.grade!==gradeFilter) return false;
        if (keyword) {
          var hay = [it.questionText,it.myAnswer,it.correctAnswer].concat(it.knowledgePoints||[]).join(' ').toLowerCase();
          if (hay.indexOf(keyword)===-1) return false;
        }
        return true;
      });

      var area = document.getElementById('list-area');
      if (items.length===0) {
        area.innerHTML = '<div class="state"><div class="big">○</div><h3>还没有错题</h3><p>点击上方「录入错题」，拍下第一道题</p></div>';
        return;
      }
      var html = items.map(function(it){
        var tags = (it.knowledgePoints||[]).slice(0,3).join(' · ');
        // 题干：新版存 questionHtml 直接按富文本渲染；老数据用纯文本转义兜底
        var qHtml = it.questionHtml ? sanitizeRichHtml(it.questionHtml) : esc(it.questionText || '');
        if (!qHtml) qHtml = '<span style="color:var(--hint)">（见题目照片）</span>';
        var mKey = it.mastery || 'unmastered';
        var mClass = mKey==='mastered'?'b-mastered':(mKey==='reviewing'?'b-reviewing':'b-unmastered');
        var d = new Date(it.updatedAt||Date.now());
        var time = (d.getMonth()+1)+'-'+d.getDate();
        var img = it.imagePath ? '<img class="thumb" src="'+it.imagePath+'" onclick="event.stopPropagation();App.viewImage(\''+it.id+'\')">' : '';
        // 同步展示字段：错因 / 难度 / 我的错答 / 正确答案解析
        var detail = '';
        detail += '<div class="detail-row"><span class="dk">错因</span><span class="dv">'+esc(it.errorType||'未标注')+'</span></div>';
        detail += '<div class="detail-row"><span class="dk">难度</span><span class="dv">'+esc(it.difficulty||'未标注')+'</span></div>';
        if (it.myAnswer) detail += '<div class="detail-row wrong"><span class="dk">我的错答</span><span class="dv">'+esc(it.myAnswer)+'</span></div>';
        if (it.correctAnswer) detail += '<div class="detail-row right"><span class="dk">正确答案</span><span class="dv">'+esc(it.correctAnswer)+'</span></div>';
        return '<div class="card" onclick="App.edit(\''+it.id+'\')">'+
          '<div class="card-head">'+
            '<span class="badge b-subject">'+esc(it.subject||'未分类')+'</span>'+
            '<span class="badge b-grade">'+esc((it.grade||'未分类')+(it.gradeTerm&&it.grade!=='未分类'?it.gradeTerm:''))+'</span>'+
            '<span class="badge '+mClass+'">'+MASTERY[mKey]+'</span>'+
            '<span class="card-time">'+time+'</span>'+
          '</div>'+
          '<div class="card-body">'+img+'<div class="card-text">'+
            '<div class="qtext">'+qHtml+'</div>'+
            (tags?'<div class="tags">'+esc(tags)+'</div>':'')+
          '</div></div>'+
          detail+
          '<div class="card-foot"><span>已复习 '+(it.reviewCount||0)+' 次</span><span class="edit">点击编辑 ›</span></div>'+
          '<div class="card-tools" onclick="event.stopPropagation()">'+
            '<button type="button" onclick="App.showSimilar(\''+it.id+'\')">◇ 找类似题</button>'+
            '<button type="button" onclick="App.openExport(\''+it.id+'\')">↓ 导出本题</button>'+
          '</div>'+
        '</div>';
      }).join('');
      area.innerHTML = html;
    },

    viewImage: function (id) {
      var it = Store.get(id);
      if (it && it.imagePath) window.open(it.imagePath, '_blank');
    },

    /* ---------- 表单 ---------- */
    resetForm: function () {
      this.editingId = '';
      this.currentImage = '';
      document.getElementById('add-title').textContent = '录入错题';
      document.getElementById('f-question').innerHTML = '';
      document.getElementById('f-myanswer').value = '';
      document.getElementById('f-correct').value = '';
      document.getElementById('f-knowledge').value = '';
      document.getElementById('f-source').value = '';
      document.getElementById('f-errtype').value = ERROR_TYPES[0];
      document.getElementById('f-diff').value = '基础';
      document.getElementById('f-mastery').value = 'unmastered';
      document.getElementById('mastery-field').classList.add('hidden');
      this._setPreview('');
      document.getElementById('del-btn').classList.add('hidden');
      document.getElementById('ocr-status').textContent = '拍照后点云端识别，文字会自动填入题干，题中图形按原样保留';
      this.clearOCRReview();
      this.resetClassify();
    },

    // 预览图（含框选层）统一显隐：照片节点已包在 #preview-wrap 里，两者必须同步
    _setPreview: function (src) {
      var p = document.getElementById('preview');
      var w = document.getElementById('preview-wrap');
      var ib = document.getElementById('imgbox');
      if (src && p) {
        p.src = src; p.classList.remove('hidden');
        if (w) w.classList.remove('hidden');
        if (ib) ib.classList.add('hidden');
      } else {
        if (p) p.classList.add('hidden');
        if (w) w.classList.add('hidden');
        if (ib) ib.classList.remove('hidden');
        this.cancelCrop();
      }
    },

    clearOCRReview: function () {
      var r = document.getElementById('ocr-result');
      if (r) r.value = '';
      var rv = document.getElementById('ocr-review');
      if (rv) rv.classList.add('hidden');
      var cf = document.getElementById('ocr-conf');
      if (cf) cf.textContent = '';
    },

    edit: function (id) {
      var it = Store.get(id);
      if (!it) return;
      this.editingId = id;
      this.currentImage = it.imagePath || '';
      document.getElementById('add-title').textContent = '编辑错题';
      document.getElementById('f-question').innerHTML = it.questionHtml || esc(it.questionText || '');
      document.getElementById('f-myanswer').value = it.myAnswer || '';
      document.getElementById('f-correct').value = it.correctAnswer || '';
      document.getElementById('f-knowledge').value = (it.knowledgePoints||[]).join('、');
      document.getElementById('f-source').value = it.source || '';
      document.getElementById('f-errtype').value = it.errorType || ERROR_TYPES[0];
      document.getElementById('f-diff').value = it.difficulty || '基础';
      document.getElementById('f-mastery').value = it.mastery || 'unmastered';
      document.getElementById('mastery-field').classList.remove('hidden');
      document.getElementById('del-btn').classList.remove('hidden');
      this._setPreview(this.currentImage);
      document.getElementById('ocr-status').textContent = '拍照后点云端识别，文字会自动填入题干，题中图形按原样保留';
      this.clearOCRReview();
      // 编辑已有错题：沿用学生此前确认的学科/年级，不被自动判定覆盖
      this.selectedSubject = (it.subject && it.subject !== '未分类') ? it.subject : '';
      this.selectedGrade = (it.grade && it.grade !== '未分类') ? it.grade : '';
      this.selectedTerm = it.gradeTerm || '';
      this.classifyLocked = true;
      this.classifyHint = '沿用已保存的学科与年级，如需修改点上方标签。';
      this.renderChips();
      this.go('add');
    },

    onImage: function (event) {
      var file = event.target.files[0];
      if (!file) return;
      var self = this;
      var reader = new FileReader();
      reader.onload = function (e) {
        var raw = e.target.result;
        var img = new Image();
        img.onload = function () {
          try {
            self._pickedImg = img; // 留存原图，供识别失败时降档重试
            self.compressToLimit(img, 400, function (data, kb) {
              self.currentImage = data;
              self.showPickedImage(kb);
            });
          } catch (ce) {
            self.currentImage = raw;
            self.showPickedImage();
          }
        };
        // onload 不触发时（部分微信 WebView 对 base64 图片解码异常），用 FileReader 原始 dataURL 再试一次
        img.onerror = function () {
          var img2 = new Image();
          img2.onload = function () {
            try {
              self._pickedImg = img2;
              self.compressToLimit(img2, 400, function (data, kb) {
                self.currentImage = data; self.showPickedImage(kb);
              });
            } catch (ce2) { self.currentImage = raw; self.showPickedImage(); }
          };
          img2.onerror = function () { self.currentImage = raw; self.showPickedImage(); };
          img2.src = raw;
        };
        img.src = raw;
      };
      reader.readAsDataURL(file);
    },

    // 多级强制压缩：逐级降低边长与质量，直到 JPEG 体积 ≤ maxKB，避免微信 WebView 因超大 body 报 Load failed。
    compressToLimit: function (img, maxKB, callback) {
      var sides = [1400, 1200, 1000, 820, 680];
      var quals = [0.78, 0.72, 0.66, 0.58, 0.5];
      var best = null;
      function step(i) {
        if (i >= sides.length) { callback(best.data, best.kb); return; }
        var w = img.width, h = img.height;
        var scale = Math.min(1, sides[i] / Math.max(w, h));
        var cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
        var canvas = document.createElement('canvas');
        canvas.width = cw; canvas.height = ch;
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cw, ch);
        ctx.drawImage(img, 0, 0, cw, ch);
        var data = canvas.toDataURL('image/jpeg', quals[i]);
        var kb = Math.round(data.length * 0.75 / 1024);
        if (!best || kb < best.kb) best = { data: data, kb: kb };
        if (kb <= maxKB) { callback(data, kb); return; }
        step(i + 1);
      }
      step(0);
    },

    showPickedImage: function (kb) {
      this._setPreview(this.currentImage);
      this.clearOCRReview();
      if (typeof kb !== 'number') kb = Math.round(this.currentImage.length * 0.75 / 1024);
      this.currentImageKB = kb;
      var st = document.getElementById('ocr-status');
      if (st) st.textContent = '图片已就绪（已压缩至 ' + kb + ' KB），可点视觉识别或普通云端识别';
      this.toast('图片已就绪（已压缩至 ' + kb + ' KB），可点视觉识别');
    },

    previewImg: function () {
      if (this.currentImage) window.open(this.currentImage, '_blank');
    },

    save: function () {
      var qHtml = sanitizeRichHtml(document.getElementById('f-question').innerHTML);
      var qText = richHtmlToText(qHtml).trim();
      if (!qText && !this.currentImage) { this.toast('请拍照或填写题干'); return; }
      var old = this.editingId ? Store.get(this.editingId) : null;
      var data = {
        imagePath: this.currentImage,
        questionText: qText,
        questionHtml: qHtml,
        subject: this.selectedSubject || (old && old.subject) || '未分类',
        grade: this.selectedGrade || (old && old.grade) || '未分类',
        gradeTerm: this.selectedTerm || (old && old.gradeTerm) || '',
        autoClassify: this._lastClassify || null,
        errorType: document.getElementById('f-errtype').value,
        difficulty: document.getElementById('f-diff').value,
        myAnswer: document.getElementById('f-myanswer').value.trim(),
        correctAnswer: document.getElementById('f-correct').value.trim(),
        knowledgePoints: document.getElementById('f-knowledge').value.split(/[、,，\s]+/).map(function(s){return s.trim();}).filter(Boolean),
        source: document.getElementById('f-source').value.trim()
      };
      var saved = null, isNew = false;
      if (this.editingId) {
        data.mastery = document.getElementById('f-mastery').value;
        saved = Store.update(this.editingId, data);
        this.toast('已更新');
      } else {
        data.mastery = 'unmastered';
        saved = Store.create(data);
        isNew = true;
        this.toast('已收入错题库');
      }
      this.editingId = '';
      this.go('home');
      // 新收录后按错因自动推荐类似题（编辑更新不打断用户）
      if (isNew && saved && saved.id) this.showSimilar(saved.id);
    },

    del: function () {
      if (!this.editingId) return;
      var self = this;
      if (confirm('确认删除这道错题？删除后不可恢复。')) {
        Store.remove(this.editingId);
        self.editingId = '';
        self.toast('已删除');
        self.go('home');
      }
    },

    /* ---------- OCR 后处理与校对（云端识别共用） ---------- */

    // 后处理校正：全角半角、中文断行合并、数学符号规范、杂讯清理
    postProcessOCR: function (text, mode) {
      var s = String(text || '');
      // 全角数字/字母 → 半角
      s = s.replace(/[\uFF10-\uFF19]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); });
      s = s.replace(/[\uFF21-\uFF3A]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); });
      s = s.replace(/[\uFF41-\uFF5A]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); });
      // 全角运算符 → 规范符号（全角括号在中文题干保留，仅公式模式转半角）
      s = s.replace(/\uFF1D/g, '=').replace(/\uFF0B/g, '+').replace(/\uFF0D/g, '-')
           .replace(/\uFF0A/g, '×').replace(/\uFF0F/g, '/');
      // 数字×数字（OCR 常把乘号识别成字母 x/X）
      s = s.replace(/(\d)\s*[xX]\s*(\d)/g, '$1×$2');
      // 中文之间的多余空格
      s = s.replace(/([\u4e00-\u9fa5])\s+([\u4e00-\u9fa5])/g, '$1$2');
      // 断行合并：行尾中文/中文标点 + 下行中文或左括号 → 合并（题干常见被拆行）
      var lines = s.split('\n');
      var merged = [];
      for (var i = 0; i < lines.length; i++) {
        var cur = lines[i].trim();
        if (!cur) {
          // 空行作为段落分隔，最多保留一个，且不在开头
          if (merged.length && merged[merged.length - 1] !== '') merged.push('');
          continue;
        }
        var prev = merged.length ? merged[merged.length - 1] : '';
        if (prev && /[\u4e00-\u9fa5，。；：、？！）]$/.test(prev) &&
            /^[（(\u4e00-\u9fa5]/.test(cur)) {
          merged[merged.length - 1] = prev + cur;
        } else { merged.push(cur); }
      }
      while (merged.length && merged[0] === '') merged.shift();
      while (merged.length && merged[merged.length - 1] === '') merged.pop();
      s = merged.join('\n');
      // 公式模式额外规范
      if (mode === 'formula') {
        s = s.replace(/\uFF08/g, '(').replace(/\uFF09/g, ')')
             .replace(/<=/g, '≤').replace(/>=/g, '≥').replace(/<>/g, '≠');
      }
      return s;
    },

    // 把纯文本以 HTML 富文本形式写入题干：转义防注入，换行转 <br>，全部内容不截断
    fillQuestionHtml: function (text, append) {
      var el = document.getElementById('f-question');
      if (!el || !text) return;
      var html = sanitizeRichHtml(esc(text).replace(/\n/g, '<br>'));
      if (append && el.innerHTML.trim()) {
        el.innerHTML = el.innerHTML.replace(/(<br\s*\/?\s*>|\s)+$/, '') + '<br>' + html;
      } else {
        el.innerHTML = html;
      }
    },

    // 把校对区结果填入富文本题干（replace）或追加（append）
    applyOCR: function (append) {
      var text = document.getElementById('ocr-result').value.trim();
      if (!text) { this.toast('校对区为空'); return; }
      this.fillQuestionHtml(text, append);
      this.autoClassify();
      this.toast(append ? '已追加到题干' : '已填入题干');
      try { document.getElementById('f-question').focus(); } catch (e) {}
    },

    // 富文本工具栏命令（加粗/上下标/标红等）
    richCmd: function (cmd, val) {
      var el = document.getElementById('f-question');
      if (!el) return;
      try { el.focus(); document.execCommand(cmd, false, val || null); } catch (e) {}
    },

    // 在校对区光标处插入数学符号
    insertSymbol: function (sym) {
      var el = document.getElementById('ocr-result');
      var s = el.selectionStart, e = el.selectionEnd;
      var v = el.value;
      el.value = v.slice(0, s) + sym + v.slice(e);
      var pos = s + sym.length;
      el.focus();
      try { el.setSelectionRange(pos, pos); } catch (err) {}
    },

    /* ---------- 云端 OCR（OCR.space，识别率更高，但照片会上传到第三方） ---------- */
    getOCRKey: function () {
      return (localStorage.getItem(OCR_KEY_STORAGE) || '').trim() || OCRSPACE_DEFAULT_KEY;
    },
    saveOCRKey: function () {
      var v = (document.getElementById('ocr-key').value || '').trim();
      if (v) {
        localStorage.setItem(OCR_KEY_STORAGE, v);
        this.toast('已保存 API Key（仅存本机）');
      } else {
        localStorage.removeItem(OCR_KEY_STORAGE);
        this.toast('已清除，恢复使用公共测试 key');
      }
    },

    runCloudOCR: function () {
      var self = this;
      if (!this.currentImage) { this.toast('请先选择照片'); return; }

      // 首次使用需知情同意（照片将上传到第三方服务器）
      var consented = localStorage.getItem(OCR_CONSENT_STORAGE) === '1';
      if (!consented) {
        var ok = confirm('云端识别说明\n\n· 题目照片将上传到第三方服务 OCR.space 进行识别\n· 识别完成后网页不会保存照片副本，但第三方会短暂处理该图片\n· 若不希望照片外传，请手动录入题干\n\n是否同意并继续？');
        if (!ok) return;
        localStorage.setItem(OCR_CONSENT_STORAGE, '1');
      }

      var btn = document.getElementById('ocr-cloud-btn');
      var status = document.getElementById('ocr-status');
      var confEl = document.getElementById('ocr-conf');
      var review = document.getElementById('ocr-review');
      btn.disabled = true; review.classList.add('hidden'); confEl.textContent = '';
      status.textContent = '正在上传并识别（云端）…';

      // dataURL → base64（OCR.space 接受带 data:image 前缀的 base64Image）
      var base64 = this.currentImage;
      var lang = (document.getElementById('ocr-lang') || {}).value || 'chs';
      var engine = (document.getElementById('ocr-engine') || {}).value || '2';
      var form = new FormData();
      form.append('apikey', this.getOCRKey());
      form.append('base64Image', base64);
      form.append('language', lang);
      form.append('isOverlayRequired', 'false');
      form.append('OCREngine', engine);
      form.append('scale', 'true');
      form.append('detectOrientation', 'true');

      fetch('https://api.ocr.space/parse/image', { method: 'POST', body: form })
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        })
        .then(function (res) {
          if (res.IsErroredOnProcessing) {
            var em = (res.ErrorMessage && (Array.isArray(res.ErrorMessage) ? res.ErrorMessage.join('；') : res.ErrorMessage)) || '识别失败';
            throw new Error(em);
          }
          var results = res.ParsedResults || [];
          var raw = results.map(function (x) { return x.ParsedText || ''; }).join('\n');
          var text = self.postProcessOCR(raw, 'general').replace(/\n{2,}/g, '\n').trim();
          if (!text) { status.textContent = '未识别到文字，请换张更清晰的照片'; self.toast('未识别到文字'); return; }
          // 关键：识别后自动把全部内容以 HTML 富文本形式填入题干，并滚动到题干让用户看到
          self.fillQuestionHtml(text, false);
          document.getElementById('ocr-result').value = text;
          review.classList.remove('hidden');
          confEl.innerHTML = '<b style="color:var(--green)">云端识别完成 · 已自动填入题干</b>' +
            (self.getOCRKey() === OCRSPACE_DEFAULT_KEY ? ' · 使用公共测试key（有速率限制）' : '');
          status.textContent = '识别完成，全部内容已填入下方题干';
          self.toast('识别完成，已填入题干');
          try {
            var q = document.getElementById('f-question');
            q.scrollIntoView({ behavior: 'smooth', block: 'center' });
            q.classList.add('ocr-flash');
            setTimeout(function () { q.classList.remove('ocr-flash'); }, 1200);
          } catch (e) {}
        })
        .catch(function (err) {
          var msg = String(err && err.message || err);
          status.textContent = '云端识别失败：' + msg.slice(0, 40);
          self.toast('云端识别失败，请手动输入或重试');
          console.error(err);
        })
        .then(function () { btn.disabled = false; });
    },

    /* ---------- 视觉大模型识别（转录文字 + 题中图形原样保留） ---------- */

    // 转录 Prompt：学科通用；文字转 HTML，题中图形只留占位标记，后续由本机裁剪回填原图
    VISION_PROMPT: '这是一张中国初中学生的题目照片（可能是语文/数学/英语/物理/化学/生物/地理任一学科）。' +
      '请完成【印刷体题干】的图文分离转录，输出 HTML 富文本片段，严格遵循：\n' +
      '1. 只输出一个 HTML 片段，不要任何解释、不要 markdown 代码块、不要引言和结尾语。\n' +
      '2. 分数写成 <span class="frac"><span class="n">分子</span><span class="d">分母</span></span>；上标用 <sup>，下标用 <sub>；根号用 √；乘号 ×，除号 ÷；换行用 <br>；保留题号、括号、单位与选项。\n' +
      '3. 【图形保真】凡原卷上以图片形式出现的部分——几何图形、函数图象、统计表与统计图、电路图/实验装置图、实物图、地图、流程图、坐标系图等——一律不要用文字描述、不要用符号拼画、也不要用 <table> 重画，改为在该部分原本出现的位置插入占位标记 <img data-fig="1" alt="一句话说明图里画了什么">，编号从 1 递增；若题干里有"如图/读图/见图/如下表"等字样，把标记紧跟在该字样之后。\n' +
      '4. 图形内部的标注与数据（坐标刻度、点标号 A/B/C、表格里的数字）不要重复抄进文字，避免与图片内容重复。\n' +
      '5. 填空题括号里的手写答案是学生作答，绝对不要识别；只保留印刷体空括号（　），不要把整数手写答案套成分数（如把 30 写成 30/1）。\n' +
      '6. 不要包含红笔/铅笔的手写批改、手写答案、得分、页眉页脚（学校/班级/第X页）。\n' +
      '7. 看不清的字用 □ 代替，不要猜测。\n' +
      '8. 只转录题干本身：绝不输出解答、分析、注释或"注：/【分析】/解："等补充内容，转录到题干最后一句立刻停止。\n' +
      '现在开始转录：',

    // 图形定位 Prompt：让视觉模型给出图形区域的归一化坐标框（Qwen-VL grounding 习惯格式）
    FIGURE_PROMPT: '图中是一道初中题目。请找出其中所有【非文字的图形区域】：几何图形、函数图象、统计图与表格、' +
      '电路图或实验装置图、实物图、地图、流程图、坐标系图等。用 JSON 数组输出，每个图形一项：\n' +
      '[{"bbox_2d":[x1,y1,x2,y2],"label":"图形类型简述"}]\n' +
      '坐标按图片宽高的千分比归一化为 0-1000 的整数，须满足 x1<x2、y1<y2，框要包含图形及其字母标注并四周留一点空白。' +
      '只输出 JSON 数组，不要任何解释；若没有这类图形，输出 []。',

    // 统一发起一次视觉问答（含微信 WebView 大 body 失败后的降档重试），返回模型文本
    visionAsk: function (prompt, maxTokens, statusEl) {
      var self = this;
      var model = (document.getElementById('vision-model') || {}).value || VISION_MODELS[0];
      function payload(img) {
        return {
          model: model, temperature: 0, max_tokens: maxTokens,
          messages: [{ role: 'user', content: [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: img } }
          ]}]
        };
      }
      // 简单请求(text/plain + 口令放 body，无预检)优先；403 时回退旧版 header 方式
      function send(pl) {
        var simple = Object.assign({}, pl, { accessToken: VISION_PROXY_TOKEN, token: VISION_PROXY_TOKEN });
        return fetch(VISION_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(simple) })
          .then(function (r) {
            if (r.status === 403) {
              return fetch(VISION_ENDPOINT, {
                method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Access-Token': VISION_PROXY_TOKEN }, body: JSON.stringify(pl)
              });
            }
            return r;
          });
      }
      function post(pl) {
        return send(pl).then(function (r) {
          return r.json().then(function (d) {
            if (!r.ok) throw new Error(d.message || d.error || ('HTTP ' + r.status));
            var c = d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content;
            return String(c == null ? '' : c);
          });
        });
      }
      return post(payload(this.currentImage)).catch(function (err1) {
        var m = String(err1 && err1.message || err1);
        if (!/Load failed|Failed to fetch|network|NetworkError/i.test(m) || !self._pickedImg) throw err1;
        if (statusEl) statusEl.textContent = '首次请求失败，正在降低图片体积重试…';
        return new Promise(function (resolve, reject) {
          try {
            self.compressToLimit(self._pickedImg, 180, function (d2) {
              post(payload(d2)).then(resolve).catch(reject);
            });
          } catch (e2) { reject(err1); }
        });
      });
    },

    runVisionOCR: function () {
      var self = this;
      if (!this.currentImage) { this.toast('请先选择照片'); return; }

      var consented = localStorage.getItem(VISION_CONSENT_STORAGE) === '1';
      if (!consented) {
        var ok = confirm('视觉大模型识别说明\n\n· 题目照片会经安全服务上传，由视觉模型识别分数、公式等版式，识别率远高于传统 OCR\n· 题目中的图形（几何图、函数图象、电路图、统计图等）会被自动定位并裁剪，按原图样式存进题干，不做重绘\n· 网页不保存照片副本，第三方会短暂处理该图片用于识别\n· 使用服务端配置的视觉模型，免费模型不产生费用，无需你填写任何 Key\n\n是否同意并继续？');
        if (!ok) return;
        localStorage.setItem(VISION_CONSENT_STORAGE, '1');
      }

      var btn = document.getElementById('vision-btn');
      var status = document.getElementById('ocr-status');
      var confEl = document.getElementById('ocr-conf');
      var review = document.getElementById('ocr-review');
      var wantFig = !!(document.getElementById('opt-figures') || {}).checked;
      btn.disabled = true; review.classList.add('hidden'); confEl.textContent = '';
      var kb = this.currentImageKB || Math.round(this.currentImage.length * 0.75 / 1024);
      status.textContent = '视觉模型识别中（图片 ' + kb + ' KB，约 3-8 秒）…';

      this.visionAsk(this.VISION_PROMPT, 1500, status)
        .then(function (content) {
          var html = String(content).trim()
            .replace(/^```(?:html)?\s*/i, '').replace(/```\s*$/, '').trim();
          if (!html) throw new Error('视觉模型未返回内容');
          var wanted = (html.match(/<img[^>]*data-fig/gi) || []).length;
          if (!wanted || !wantFig) {
            if (wanted && !wantFig) status.textContent = '文字已转录（未勾选"保留题中图形"，图形位置仅留文字提示）';
            return self.attachFigures(html, []);
          }
          status.textContent = '文字已转录，正在定位题中图形（' + wanted + ' 处）…';
          return self.visionAsk(self.FIGURE_PROMPT, 600, status)
            .then(function (txt) { return self.attachFigures(html, self.parseBoxes(txt)); })
            .catch(function () { return self.attachFigures(html, []); });   // 定位失败不阻断文字入库
        })
        .then(function (att) {
          var safe = sanitizeVisionHtml(att.html);
          self.fillQuestionRawHtml(safe);
          document.getElementById('ocr-result').value = richHtmlToText(safe);
          review.classList.remove('hidden');
          var figTxt;
          if (!att.wanted) figTxt = '本题为纯文字题';
          else if (att.attached) figTxt = '题中图形 ' + att.attached + '/' + att.wanted + ' 处已按原图保留';
          else figTxt = '图形未自动定位，可点「手动框选题中图形」补图';
          confEl.innerHTML = '<b style="color:var(--green)">识别完成 · 文字已转富文本 · ' + figTxt + '</b>';
          status.textContent = '识别完成：文字转成富文本（分数为上下结构），图形保留原样式';
          self.autoClassify();      // 顺带自动判定学科与人教版年级
          self.toast('识别完成');
          try {
            var q = document.getElementById('f-question');
            q.scrollIntoView({ behavior: 'smooth', block: 'center' });
            q.classList.add('ocr-flash');
            setTimeout(function () { q.classList.remove('ocr-flash'); }, 1200);
          } catch (e) {}
        })
        .catch(function (err) {
          var msg = String(err && err.message || err);
          var friendly;
          if (/Failed to fetch|NetworkError|Load failed|fetch failed|network/i.test(msg)) {
            friendly = '无法连接识别服务，请检查网络后重试';
          } else if (/401|403|unauthor|forbidden/i.test(msg)) {
            friendly = '服务暂不可用（访问被拒绝），请稍后重试';
          } else if (/404|not found/i.test(msg)) {
            friendly = '识别服务地址异常，请联系管理员';
          } else {
            friendly = msg.slice(0, 120);
          }
          var show = friendly + '〔' + msg.slice(0, 60) + '〕';
          status.textContent = '视觉识别失败：' + show;
          if (confEl) confEl.innerHTML = '<b style="color:#e74c3c">识别失败：' + show + '</b>';
          self.toast('识别失败：' + show);
          console.error('[视觉识别] 完整错误：', err);
        })
        .then(function () { btn.disabled = false; });
    },

    /* ---------- 题中图形：坐标解析 → 本机裁剪 → 原样内嵌 ---------- */

    // 解析模型返回的图形框；兼容 0-1000 归一化与绝对像素两种口径
    parseBoxes: function (txt) {
      var t = String(txt || '').replace(/```/g, '').trim();
      var out = [], a = t.indexOf('['), b = t.lastIndexOf(']');
      if (a >= 0 && b > a) {
        try {
          var arr = JSON.parse(t.slice(a, b + 1));
          if (Array.isArray(arr)) arr.forEach(function (o) {
            if (o && Array.isArray(o.bbox_2d) && o.bbox_2d.length === 4) out.push({ bbox: o.bbox_2d, label: o.label || '题中图形' });
            else if (Array.isArray(o) && o.length === 4) out.push({ bbox: o, label: '题中图形' });
          });
        } catch (e) { out = []; }
      }
      if (!out.length) {   // JSON 解析失败时退化为正则捞四元组
        var re = /\[\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\]/g, m;
        while ((m = re.exec(t))) out.push({ bbox: [+m[1], +m[2], +m[3], +m[4]], label: '题中图形' });
      }
      var maxV = 0;
      out.forEach(function (o) { o.bbox.forEach(function (v) { if (+v > maxV) maxV = +v; }); });
      var abs = maxV > 1000;   // 超过 1000 判定为绝对像素坐标
      return out.map(function (o) { return { bbox: o.bbox.map(function (v) { return +v; }), label: o.label, abs: abs }; })
        .filter(function (o) { return o.bbox.every(function (v) { return isFinite(v); }); })
        .sort(function (p, q) { return (p.bbox[1] - q.bbox[1]) || (p.bbox[0] - q.bbox[0]); }); // 按阅读顺序
    },

    // 按归一化比例从当前照片裁剪（白底、限长边、限体积），返回 dataURL
    cropFraction: function (x1, y1, x2, y2) {
      var self = this;
      return new Promise(function (resolve, reject) {
        if (!self.currentImage) { reject(new Error('没有照片')); return; }
        var img = new Image();
        img.onload = function () {
          try {
            var W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
            var xa = Math.max(0, Math.min(x1, x2)), xb = Math.min(1, Math.max(x1, x2));
            var ya = Math.max(0, Math.min(y1, y2)), yb = Math.min(1, Math.max(y1, y2));
            var sw = Math.max(8, Math.round((xb - xa) * W)), sh = Math.max(8, Math.round((yb - ya) * H));
            var scale = Math.min(1, FIG_MAX_SIDE / Math.max(sw, sh));
            var cw = Math.max(1, Math.round(sw * scale)), ch = Math.max(1, Math.round(sh * scale));
            var canvas = document.createElement('canvas');
            canvas.width = cw; canvas.height = ch;
            var ctx = canvas.getContext('2d');
            ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cw, ch);
            ctx.drawImage(img, Math.round(xa * W), Math.round(ya * H), sw, sh, 0, 0, cw, ch);
            var q = 0.86, data = canvas.toDataURL('image/jpeg', q), i, kbx;
            for (i = 0; i < 4; i++) {
              kbx = Math.round(data.length * 0.75 / 1024);
              if (kbx <= FIG_TARGET_KB) break;
              q = Math.max(0.4, q * 0.78); data = canvas.toDataURL('image/jpeg', q);
            }
            resolve({ data: data, w: cw, h: ch, kb: Math.round(data.length * 0.75 / 1024) });
          } catch (e) { reject(e); }
        };
        img.onerror = function () { reject(new Error('照片解码失败')); };
        img.src = self.currentImage;
      });
    },

    cropFigure: function (box) {
      var self = this;
      return new Promise(function (resolve, reject) {
        if (!self.currentImage) { reject(new Error('没有照片')); return; }
        var img = new Image();
        img.onload = function () {
          var W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
          var f = box.abs ? [box.bbox[0] / W, box.bbox[1] / H, box.bbox[2] / W, box.bbox[3] / H]
                          : [box.bbox[0] / 1000, box.bbox[1] / 1000, box.bbox[2] / 1000, box.bbox[3] / 1000];
          // 四周留白：模型给的框常紧贴图形边缘，会切掉字母标注
          self.cropFraction(f[0] - FIG_PAD_X, f[1] - FIG_PAD_Y, f[2] + FIG_PAD_X, f[3] + FIG_PAD_Y)
            .then(resolve).catch(reject);
        };
        img.onerror = function () { reject(new Error('照片解码失败')); };
        img.src = self.currentImage;
      });
    },

    // 把模型留下的 <img data-fig="N"> 占位替换成裁剪好的原图（按阅读顺序逐位配对）
    attachFigures: function (html, boxes) {
      var self = this;
      var marks = [], re = /<img[^>]*\bdata-fig\s*=\s*["']?(\d+)["']?[^>]*>/gi, m;
      while ((m = re.exec(html))) marks.push({ full: m[0], pos: m.index, idx: +m[1], raw: m[0] });
      if (!marks.length) return Promise.resolve({ html: html, attached: 0, wanted: 0, extra: boxes.length });

      var chain = Promise.resolve([]);
      marks.forEach(function (mk, k) {
        chain = chain.then(function (acc) {
          function miss(reason) {
            return acc.concat([{ pos: mk.pos, len: mk.full.length, ok: 0,
              out: '<span class="qfig-miss">［图形' + mk.idx + '：' + reason + '］</span>' }]);
          }
          var box = boxes[k];
          if (!box) return miss('未定位到，可用「手动框选题中图形」补图');
          return self.cropFigure(box).then(function (r) {
            var am = /alt\s*=\s*"([^"]*)"/i.exec(mk.raw) || /alt\s*=\s*'([^']*)'/i.exec(mk.raw);
            var alt = am && am[1] ? am[1] : (box.label || '题中图形');
            return acc.concat([{ pos: mk.pos, len: mk.full.length, ok: 1,
              out: '<img class="qfig" src="' + r.data + '" alt="' + esc(alt) + '">' }]);
          }).catch(function () { return miss('裁剪失败，可用「手动框选题中图形」补图'); });
        });
      });
      return chain.then(function (list) {
        var out = '', last = 0, attached = 0;
        list.forEach(function (r) {
          if (r.pos < last) return;                       // 重叠匹配兜底，跳过
          out += html.slice(last, r.pos) + r.out;
          last = r.pos + r.len;
          if (r.ok) attached++;
        });
        out += html.slice(last);
        return { html: out, attached: attached, wanted: marks.length, extra: Math.max(0, boxes.length - marks.length) };
      });
    },

    /* ---------- 手动框选题中图形（自动定位失败的兜底，也支持不识别只贴图） ---------- */
    _cropping: false, _cropStart: null, _cropEnd: null,

    startCrop: function () {
      if (!this.currentImage) { this.toast('请先选择照片'); return; }
      var wrap = document.getElementById('preview-wrap'), pv = document.getElementById('preview'), layer = document.getElementById('crop-layer');
      if (!wrap || !pv || !layer) { this.toast('当前页面不支持框选，请升级到最新版'); return; }
      this._setPreview(this.currentImage);
      layer.classList.remove('hidden'); wrap.classList.add('cropping');
      this._cropping = true;
      var tip = document.getElementById('crop-tip');
      if (tip) tip.classList.remove('hidden');
      this.toast('在照片上按住拖动，框住题目里的图形');
    },
    cancelCrop: function () {
      var wrap = document.getElementById('preview-wrap'), layer = document.getElementById('crop-layer');
      this._cropping = false; this._cropStart = null; this._cropEnd = null;
      if (layer) {
        layer.classList.add('hidden');
        var bx = document.getElementById('crop-box'); if (bx) bx.style.display = 'none';
      }
      if (wrap) wrap.classList.remove('cropping');
      var tip = document.getElementById('crop-tip'); if (tip) tip.classList.add('hidden');
    },
    _cropPoint: function (ev) {
      var layer = document.getElementById('crop-layer');
      var r = layer.getBoundingClientRect();
      var cx = ev.touches && ev.touches.length ? ev.touches[0].clientX : ev.clientX;
      var cy = ev.touches && ev.touches.length ? ev.touches[0].clientY : ev.clientY;
      return {
        x: Math.max(0, Math.min(1, (cx - r.left) / r.width)),
        y: Math.max(0, Math.min(1, (cy - r.top) / r.height))
      };
    },
    _bindCrop: function () {
      var self = this;
      var layer = document.getElementById('crop-layer'), box = document.getElementById('crop-box');
      if (!layer || !box || this._cropBound) return;
      this._cropBound = true;
      function paint() {
        var p0 = self._cropStart, p1 = self._cropEnd || self._cropStart;
        if (!p0) return;
        box.style.left = (Math.min(p0.x, p1.x) * 100) + '%';
        box.style.top = (Math.min(p0.y, p1.y) * 100) + '%';
        box.style.width = (Math.abs(p1.x - p0.x) * 100) + '%';
        box.style.height = (Math.abs(p1.y - p0.y) * 100) + '%';
      }
      function down(ev) {
        if (!self._cropping) return;
        ev.preventDefault();
        self._cropStart = self._cropPoint(ev); self._cropEnd = null;
        box.style.display = 'block'; paint();
      }
      function move(ev) {
        if (!self._cropping || !self._cropStart) return;
        ev.preventDefault(); self._cropEnd = self._cropPoint(ev); paint();
      }
      function up(ev) {
        if (!self._cropping || !self._cropStart) return;
        if (ev.preventDefault) ev.preventDefault();
        var p0 = self._cropStart, p1 = self._cropEnd || p0;
        var x1 = Math.min(p0.x, p1.x), x2 = Math.max(p0.x, p1.x), y1 = Math.min(p0.y, p1.y), y2 = Math.max(p0.y, p1.y);
        self._cropStart = null; self._cropEnd = null;
        box.style.display = 'none';
        if ((x2 - x1) < 0.02 || (y2 - y1) < 0.02) { self.toast('框选区域太小，请重新拖动'); return; }
        self.cropFraction(x1, y1, x2, y2).then(function (r) {
          self.insertFigure(r.data, '手动框选的题中图形');
          self.cancelCrop();
        }).catch(function (e) { self.toast('裁剪失败：' + String(e && e.message || e).slice(0, 40)); });
      }
      layer.addEventListener('mousedown', down);
      layer.addEventListener('mousemove', move);
      window.addEventListener('mouseup', up);
      layer.addEventListener('touchstart', down, { passive: false });
      layer.addEventListener('touchmove', move, { passive: false });
      layer.addEventListener('touchend', up, { passive: false });
    },

    // 把一张图形图插入题干（优先插到光标处，否则追加到末尾）
    insertFigure: function (src, alt) {
      var el = document.getElementById('f-question');
      if (!el) return;
      var html = '<img class="qfig" src="' + src + '" alt="' + esc(alt || '题中图形') + '"><br>';
      el.focus();
      var done = false;
      try { done = document.execCommand('insertHTML', false, html); } catch (e) { done = false; }
      if (!done) el.innerHTML += html;
      this.autoClassify();
      this.toast('图形已按原样插入题干');
    },

    // 网络自检：在页面内逐项探测，输出微信 WebView 的真实失败环节，便于一次截图定位。
    diagnoseVision: function () {
      var status = document.getElementById('ocr-status');
      var box = document.getElementById('diag-result');
      var lines = [];
      function log(s) { lines.push(s); if (status) status.textContent = '自检中… ' + s; }
      function finish() {
        var text = '【网络自检】\n' + lines.join('\n');
        if (box) { box.textContent = text; box.classList.remove('hidden'); }
        if (status) status.textContent = '自检完成，结果见下方红框';
        console.log(text);
      }
      var pingBody = JSON.stringify({ model: VISION_MODELS[0], messages: [{ role: 'user', content: 'ping' }], max_tokens: 5 });
      var pingWithToken = JSON.stringify({ model: VISION_MODELS[0], messages: [{ role: 'user', content: 'ping' }], max_tokens: 5, accessToken: VISION_PROXY_TOKEN, token: VISION_PROXY_TOKEN });
      log('开始…');
      // ① 域名可达性（GET 405 为正常）
      fetch(VISION_ENDPOINT, { method: 'GET' })
        .then(function (r) { log('① 域名可达：HTTP ' + r.status + (r.status === 405 ? '（正常）' : '')); })
        .catch(function (e) { log('① 域名不可达：' + String(e && e.message || e)); })
        // ② 简单请求 + 口令放请求体（text/plain，无自定义头，无预检）——新版视觉识别走的路径
        .then(function () {
          return fetch(VISION_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: pingWithToken })
            .then(function (r) { log('② 简单请求+口令：HTTP ' + r.status + (r.ok ? '（云函数已升级，可用）' : '（云函数待升级，需部署新版）')); })
            .catch(function (e) { log('② 简单请求失败：' + String(e && e.message || e)); });
        })
        // ③ 旧通道对照：带自定义头触发预检（微信内预期失败，仅作对比）
        .then(function () {
          return fetch(VISION_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Access-Token': VISION_PROXY_TOKEN }, body: pingBody })
            .then(function (r) { log('③ 旧通道(预检)：HTTP ' + r.status); })
            .catch(function (e) { log('③ 旧通道(预检)失败：' + String(e && e.message || e) + '（已知微信限制）'); });
        })
        .then(finish)
        .catch(function (e) { log('自检中断：' + String(e && e.message || e)); finish(); });
    },

    // 直接把 HTML 写入题干（用于视觉模型已结构化的输出）
    fillQuestionRawHtml: function (html) {
      var el = document.getElementById('f-question');
      if (el) el.innerHTML = html;
    },

    /* ---------- 按错因推荐类似题 ---------- */
    // 仅推荐与当前错题同一学科的题目（不夹杂其他学科）：学科不同直接不计分，直接过滤。
    // 同学科内加权：同错因 4 分、同知识点 2 分、同难度 1 分；按得分降序取前若干。
    simScore: function (src, q) {
      var s = 0;
      // 学科硬约束：仅同学科，避免夹杂其他学科
      if (src.subject && q.subject && src.subject !== q.subject) return 0;
      if (src.errorType && q.errorType === src.errorType) s += 4;
      var srcKp = (src.knowledgePoints || []).map(function (x) { return String(x).trim(); }).filter(Boolean);
      var qKp = (q.knowledgePoints || []).map(function (x) { return String(x).trim(); }).filter(Boolean);
      qKp.forEach(function (k) { if (srcKp.some(function (a) { return a && (k.indexOf(a) >= 0 || a.indexOf(k) >= 0); })) s += 2; });
      if (src.difficulty && q.difficulty === src.difficulty) s += 1;
      return s;
    },
    showSimilar: function (id) {
      var self = this;
      var src = Store.get(id);
      if (!src) { this.toast('错题不存在'); return; }
      this.similarSourceId = id;
      var mask = document.getElementById('similar-mask');
      var modal = document.getElementById('similar-modal');
      var area = document.getElementById('similar-area');
      var title = document.getElementById('similar-title');
      if (!mask || !modal || !area) return;
      var showList = function () {
        var items = self.bankItems || [];
        var scored = items.map(function (q, idx) { return { q: q, idx: idx, s: self.simScore(src, q) }; })
          .filter(function (r) { return r.s > 0; })
          .sort(function (a, b) { return b.s - a.s; })
          .slice(0, 8);
        title.textContent = '按错因推荐类似题';
        var meta = '<div class="sim-meta">当前错题：'+esc(src.errorType||'未标注错因')+' · '+esc(src.subject||'未分类')+
          (src.knowledgePoints&&src.knowledgePoints.length ? ' · '+esc(src.knowledgePoints.slice(0,3).join('、')) : '')+'</div>';
        if (!scored.length) {
          area.innerHTML = meta + '<div class="state"><div class="big">◇</div><h3>题库暂无匹配题目</h3><p>可直接收录本题，后续题库扩充后再查看推荐</p></div>';
        } else {
          var html = meta + '<div class="sim-note">仅推荐当前学科题目，依据错因、知识点与难度匹配，共 '+scored.length+' 道；点击可加入本机错题库。</div>';
          html += scored.map(function (r) {
            var q = r.q;
            return '<div class="sim-card">'+
              '<div class="sim-head"><span class="badge b-subject">'+esc(q.subject||'未分类')+'</span>'+
              '<span class="badge b-error">'+esc(q.errorType||'例题')+'</span>'+
              '<span class="sim-score">匹配 '+r.s+'</span></div>'+
              '<div class="qtext">'+esc(q.questionText||'')+'</div>'+
              '<div class="tags">'+esc((q.knowledgePoints||[]).join(' · '))+'</div>'+
              '<button class="btn btn-ghost btn-block" style="margin-top:8px" onclick="App.addSimilar('+r.idx+')">＋ 加入错题库</button>'+
            '</div>';
          }).join('');
          area.innerHTML = html;
        }
        mask.classList.remove('hidden'); modal.classList.remove('hidden');
      };
      if (!this.bankItems || !this.bankItems.length) {
        // 题库未加载时先加载，成功与否都展示（无题库则提示）
        area.innerHTML = '<div class="state"><div class="big">◌</div><h3>正在匹配题库…</h3></div>';
        mask.classList.remove('hidden'); modal.classList.remove('hidden');
        var originLoad = this.loadBank;
        // loadBank 内部会 renderBank，此处只需等待其完成后重绘推荐
        var self2 = this;
        var wait = setInterval(function () {
          if (self2.bankItems && self2.bankItems.length) { clearInterval(wait); showList(); }
          else if (document.getElementById('bank-area') && document.getElementById('bank-area').innerHTML.indexOf('题库加载失败') >= 0) { clearInterval(wait); showList(); }
        }, 200);
        setTimeout(function () { clearInterval(wait); showList(); }, 4000);
        originLoad.call(this);
      } else {
        showList();
      }
    },
    closeSimilar: function () {
      document.getElementById('similar-mask').classList.add('hidden');
      document.getElementById('similar-modal').classList.add('hidden');
    },
    addSimilar: function (idx) {
      this.addBankItem(idx);
      this.toast('已加入本机错题库，可继续查看其他推荐');
    },

    /* ---------- 导出为图片 / PDF 保存本机 ---------- */
    openExport: function (id) {
      this.exportId = id || '';
      var mask = document.getElementById('export-mask');
      var modal = document.getElementById('export-modal');
      var scope = document.getElementById('export-scope');
      if (scope) scope.textContent = id ? '范围：当前这道错题' : '范围：全部错题';
      if (mask && modal) { mask.classList.remove('hidden'); modal.classList.remove('hidden'); }
    },
    closeExport: function () {
      document.getElementById('export-mask').classList.add('hidden');
      document.getElementById('export-modal').classList.add('hidden');
    },
    exportSelected: function (format) {
      var self = this;
      var list = this.exportId ? [Store.get(this.exportId)].filter(Boolean) : Store.list();
      if (!list.length) { this.toast('暂无可导出的错题'); return; }
      this.closeExport();
      this.toast('正在生成'+(format==='pdf'?'PDF':'图片')+'，请稍候…');
      var stage = document.getElementById('export-stage');
      if (!stage) { this.toast('导出组件不可用'); return; }
      stage.innerHTML = this.buildExportDoc(list);
      // 让浏览器完成布局后再截图
      setTimeout(function () {
        if (typeof html2canvas !== 'function') { self.toast('导出组件未加载，请检查网络'); stage.innerHTML=''; return; }
        html2canvas(stage, {
          backgroundColor:'#ffffff', scale:2, useCORS:true, logging:false,
          onclone: function (doc) {
            var n = doc.getElementById('export-stage');
            if (n) { n.style.left = '0px'; n.style.top = '0px'; n.style.zIndex = '9999'; }
          }
        })
          .then(function (canvas) {
            var stamp = new Date().toISOString().slice(0,10);
            if (format === 'png') {
              var link = document.createElement('a');
              link.download = '错题_'+(self.exportId?'单题':'合集')+'_'+stamp+'.png';
              link.href = canvas.toDataURL('image/png');
              document.body.appendChild(link); link.click(); document.body.removeChild(link);
              self.toast('图片已保存到本机下载目录');
            } else {
              self.canvasToPDF(canvas, '错题_'+(self.exportId?'单题':'合集')+'_'+stamp+'.pdf');
              self.toast('PDF 已保存到本机下载目录');
            }
            stage.innerHTML='';
          })
          .catch(function (err) { self.toast('导出失败：'+String(err&&err.message||err).slice(0,30)); stage.innerHTML=''; console.error(err); });
      }, 300);
    },
    buildExportDoc: function (items) {
      var dateStr = new Date().toLocaleDateString('zh-CN');
      var rows = items.map(function (it, i) {
        var qHtml = it.questionHtml ? sanitizeVisionHtml(it.questionHtml) : esc(it.questionText || '（见照片）');
        var img = it.imagePath ? '<img class="ex-img" src="'+it.imagePath+'">' : '';
        var ans = it.correctAnswer ? '<div class="ex-ans"><b>正确答案 / 解析：</b>'+esc(it.correctAnswer)+'</div>' : '';
        var wrong = it.myAnswer ? '<div class="ex-wrong"><b>我的错答：</b>'+esc(it.myAnswer)+'</div>' : '';
        var kp = (it.knowledgePoints||[]).length ? '<div class="ex-kp">知识点：'+esc(it.knowledgePoints.join('、'))+'</div>' : '';
        return '<div class="ex-item">'+
          '<div class="ex-head"><span class="ex-no">第 '+(i+1)+' 题</span>'+
            '<span class="ex-tag">'+esc(it.subject||'未分类')+'</span>'+
            '<span class="ex-tag">错因：'+esc(it.errorType||'未标注')+'</span>'+
            '<span class="ex-tag">难度：'+esc(it.difficulty||'未标注')+'</span></div>'+
          '<div class="ex-q">'+qHtml+'</div>'+img+wrong+ans+kp+
        '</div>';
      }).join('');
      return '<div class="ex-doc"><div class="ex-title">错题集</div>'+
        '<div class="ex-sub">共 '+items.length+' 题 · 生成日期 '+dateStr+' · 初中生错题工作台</div>'+
        rows+'</div>';
    },
    canvasToPDF: function (canvas, filename) {
      var JsPDF = (window.jspdf && window.jspdf.jsPDF) || window.jsPDF;
      if (!JsPDF) { this.toast('PDF 组件未加载'); return; }
      var pdf = new JsPDF({ orientation:'portrait', unit:'pt', format:'a4' });
      var pageW = pdf.internal.pageSize.getWidth();
      var pageH = pdf.internal.pageSize.getHeight();
      var margin = 24;
      var drawW = pageW - margin * 2;
      var scale = drawW / canvas.width;
      var sliceH = Math.floor((pageH - margin * 2) / scale); // 每页对应的源图像素高
      var y = 0, first = true;
      while (y < canvas.height) {
        var h = Math.min(sliceH, canvas.height - y);
        var tmp = document.createElement('canvas');
        tmp.width = canvas.width; tmp.height = h;
        var ctx = tmp.getContext('2d');
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, tmp.width, tmp.height);
        ctx.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
        if (!first) pdf.addPage();
        pdf.addImage(tmp.toDataURL('image/png'), 'PNG', margin, margin, drawW, h * scale);
        first = false; y += h;
      }
      pdf.save(filename);
    },

    /* ---------- 公共题库（GitHub 只读 JSON，不含学生数据） ---------- */
    loadBank: function () {
      var self = this;
      this.bankItems = [];
      var area = document.getElementById('bank-area');
      if (!area) return;
      area.innerHTML = '<div class="state"><div class="big">◌</div><h3>正在加载公共题库…</h3></div>';
      fetch(BANK_URL + '?t=' + Date.now())
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function (data) {
          self.bankItems = Array.isArray(data.questions) ? data.questions : (Array.isArray(data) ? data : []);
          self.renderBank();
        })
        .catch(function (err) {
          area.innerHTML = '<div class="state"><div class="big">☁</div><h3>题库加载失败</h3><p>请检查网络后重试</p>' +
            '<button class="btn btn-ghost" style="margin-top:14px" onclick="App.loadBank()">重新加载</button></div>';
        });
    },

    renderBank: function () {
      var area = document.getElementById('bank-area');
      if (!area) return;
      var subject = (document.getElementById('bank-subject') || {}).value || '';
      var list = [];
      for (var i = 0; i < this.bankItems.length; i++) {
        if (!subject || this.bankItems[i].subject === subject) list.push({ idx: i, q: this.bankItems[i] });
      }
      if (!list.length) {
        area.innerHTML = '<div class="state"><div class="big">◌</div><h3>暂无题目</h3><p>换个学科试试</p></div>';
        return;
      }
      var html = '<div class="bank-note">公共题库为只读示例，可一键加入本机错题库；不含任何学生个人信息。</div>';
      html += list.map(function (row) {
        var q = row.q;
        return '<div class="card bank-card">'+
          '<div class="card-head"><span class="badge b-subject">'+esc(q.subject||'未分类')+'</span>'+
          '<span class="badge b-error">'+esc(q.errorType||'例题')+'</span></div>'+
          '<div class="card-body"><div class="card-text"><div class="qtext">'+esc(q.questionText||'')+'</div>'+
          '<div class="tags">'+esc((q.knowledgePoints||[]).join(' · '))+'</div></div></div>'+
          '<button class="btn btn-ghost btn-block" style="margin-top:10px" onclick="App.addBankItem('+row.idx+')">＋ 加入我的错题本</button>'+
        '</div>';
      }).join('');
      area.innerHTML = html;
    },

    addBankItem: function (idx) {
      var q = this.bankItems[idx];
      if (!q) return;
      Store.create({
        imagePath: '', questionText: q.questionText || '', questionHtml: esc(q.questionText || ''),
        subject: q.subject || '数学',
        grade: q.grade || '初一', errorType: q.errorType || '概念不清', difficulty: q.difficulty || '基础',
        myAnswer: '', correctAnswer: q.correctAnswer || '', knowledgePoints: q.knowledgePoints || [],
        source: q.source || '公共题库', mastery: 'unmastered', reviewCount: 0
      });
      this.toast('已加入本机错题库');
    },

    /* ---------- 统计 ---------- */
    renderStats: function () {
      var items = Store.list();
      var area = document.getElementById('stats-area');
      if (items.length===0) {
        area.innerHTML = '<div class="state"><div class="big">▦</div><h3>暂无统计数据</h3><p>先录入几道错题，这里会自动生成分析</p></div>';
        return;
      }
      var total = items.length;
      var dist = function (field, order) {
        var c = {};
        items.forEach(function(it){ var k=it[field]||'未标注'; c[k]=(c[k]||0)+1; });
        return Object.keys(c).map(function(k){
          return {label:k, count:c[k], pct:Math.round(c[k]*100/total)};
        }).sort(function(a,b){return b.count-a.count;});
      };
      var bars = function (rows, color) {
        return rows.map(function(r){
          var w = r.pct<6 && r.count>0 ? 6 : r.pct;
          return '<div class="bar-row"><span class="bar-label">'+esc(r.label)+'</span>'+
            '<div class="bar-track"><div class="bar-fill" style="width:'+w+'%;background:'+color+'"></div></div>'+
            '<span class="bar-val">'+r.count+' · '+r.pct+'%</span></div>';
        }).join('');
      };
      // 掌握进度
      var mKeys = ['unmastered','reviewing','mastered'];
      var mRows = mKeys.map(function(k){
        var n = items.filter(function(it){return (it.mastery||'unmastered')===k;}).length;
        return {label:MASTERY[k], count:n, pct:Math.round(n*100/total)};
      });
      // 高频知识点
      var kc = {};
      items.forEach(function(it){ (it.knowledgePoints||[]).forEach(function(p){ kc[p]=(kc[p]||0)+1; }); });
      var kRows = Object.keys(kc).map(function(k){return {k:k,n:kc[k]};}).sort(function(a,b){return b.n-a.n;}).slice(0,5);
      var topErr = dist('errorType')[0];
      var insight = topErr ? '最常出现的错因是「'+topErr.label+'」，共 '+topErr.count+' 道，建议优先针对性复习。' : '';

      var html = '<div class="insight"><div class="lb">学情提示</div><div class="tx">'+esc(insight)+'</div>'+
        '<div style="font-size:12px;opacity:.85;margin-top:10px">已收录 '+total+' 道错题</div></div>';
      html += '<div class="stat-card"><h4>按难度分布</h4>'+bars(dist('difficulty'),'var(--blue)')+'</div>';
      html += '<div class="stat-card"><h4>按错因分布</h4>'+bars(dist('errorType'),'#fa8c16')+'</div>';
      html += '<div class="stat-card"><h4>掌握进度</h4>'+bars(mRows,'#52c41a')+'</div>';
      if (kRows.length) {
        html += '<div class="stat-card"><h4>高频知识点 Top 5</h4>'+
          kRows.map(function(r){return '<span class="tag">'+esc(r.k)+' ×'+r.n+'</span>';}).join('')+'</div>';
      }
      area.innerHTML = html;
    },

    /* ---------- 组卷重练 ---------- */
    renderReview: function () {
      var self = this;
      var area = document.getElementById('review-area');

      if (this.quizQueue.length > 0) {
        if (this.quizIndex >= this.quizQueue.length) {
          area.innerHTML = '<div class="state"><div class="big">✓</div><h3>本轮重练完成</h3>'+
            '<p>已掌握 '+this.quizResult.mastered+' 道 · 待巩固 '+this.quizResult.again+' 道</p>'+
            '<button class="btn btn-primary" style="margin-top:18px" onclick="App.quitQuiz()">返回组卷</button></div>';
          return;
        }
        var q = this.quizQueue[this.quizIndex];
        var img = q.imagePath ? '<img src="'+q.imagePath+'">' : '';
        var html = '<div class="progress"><span>第 '+(this.quizIndex+1)+' / '+this.quizQueue.length+' 题</span>'+
          '<a href="#" onclick="App.quitQuiz();return false" style="color:var(--hint)">退出</a></div>';
        var qHtml = q.questionHtml ? sanitizeRichHtml(q.questionHtml) : esc(q.questionText||'');
        if (!qHtml) qHtml = '<span style="color:var(--hint)">（见题目照片）</span>';
        html += '<div class="practice-q"><div class="card-head">'+
          '<span class="badge b-subject">'+esc(q.subject||'未分类')+'</span>'+
          '<span class="badge b-error">错因：'+esc(q.errorType||'未标注')+'</span>'+
          '<span class="badge b-error">难度：'+esc(q.difficulty||'未标注')+'</span></div>'+img+
          '<div class="q-label">题干</div><div class="q-value">'+qHtml+'</div>'+
          '<div class="q-label">我当时的错答</div><div class="q-value q-wrong">'+esc(q.myAnswer||'（未填写）')+'</div>'+
          (q.source?'<div class="q-label">来源</div><div class="q-value" style="font-size:12px;color:var(--hint)">'+esc(q.source)+'</div>':'')+
          '</div>';
        if (this.quizShowAnswer) {
          html += '<div class="answer"><div class="q-label" style="color:var(--green);margin-top:0">正确答案 / 解析</div>'+
            '<div class="q-value">'+esc(q.correctAnswer||'（未填写，可返回编辑补充）')+'</div></div>'+
            '<div class="judge"><button class="btn btn-danger" onclick="App.markQuiz(\'reviewing\')">再巩固</button>'+
            '<button class="btn btn-primary" onclick="App.markQuiz(\'mastered\')">已掌握</button></div>';
        } else {
          html += '<button class="btn btn-ghost btn-block" onclick="App.revealAnswer()">显示答案</button>';
        }
        area.innerHTML = html;
        return;
      }

      // 配置态
      var pool = Store.list().filter(function(it){ return (it.mastery||'unmastered')!=='mastered'; });
      var subjOpts = ['<option value="">全部学科</option>'].concat(SUBJECTS.map(function(s){return '<option>'+s+'</option>';})).join('');
      var errOpts = ['<option value="">全部错因</option>'].concat(ERROR_TYPES.map(function(s){return '<option>'+s+'</option>';})).join('');
      if (pool.length===0) {
        area.innerHTML = '<div class="state"><div class="big">✎</div><h3>暂无待练错题</h3><p>先去录入错题，已掌握的不进入重练</p></div>';
        return;
      }
      area.innerHTML = '<div class="card">'+
        '<div class="field"><label>按学科筛选</label><select id="q-subject">'+subjOpts+'</select></div>'+
        '<div class="field"><label>按错因筛选</label><select id="q-error">'+errOpts+'</select></div>'+
        '<div style="font-size:13px;color:var(--muted);margin:4px 0 16px">待练错题：<b style="color:var(--blue)">'+pool.length+'</b> 道（已掌握的不进入重练）</div>'+
        '<button class="btn btn-primary btn-block" onclick="App.startQuiz()">开始重练</button></div>';
    },

    startQuiz: function () {
      var s = (document.getElementById('q-subject')||{}).value || '';
      var e = (document.getElementById('q-error')||{}).value || '';
      this.quizQueue = Store.list().filter(function(it){
        if ((it.mastery||'unmastered')==='mastered') return false;
        if (s && it.subject!==s) return false;
        if (e && it.errorType!==e) return false;
        return true;
      });
      if (!this.quizQueue.length) { this.toast('该范围内没有待练错题'); return; }
      this.quizIndex = 0; this.quizShowAnswer = false; this.quizResult = {mastered:0,again:0};
      this.renderReview();
    },

    revealAnswer: function () { this.quizShowAnswer = true; this.renderReview(); },

    markQuiz: function (mastery) {
      var q = this.quizQueue[this.quizIndex];
      Store.update(q.id, { mastery: mastery, reviewCount: (q.reviewCount||0)+1, lastReviewAt: Date.now() });
      this.quizResult[mastery==='mastered'?'mastered':'again'] += 1;
      this.quizIndex += 1; this.quizShowAnswer = false;
      this.renderReview();
    },

    quitQuiz: function () { this.quizQueue=[]; this.renderReview(); },

    /* ---------- 导入导出 ---------- */
    openSync: function () {
      document.getElementById('sync-mask').classList.remove('hidden');
      document.getElementById('sync-modal').classList.remove('hidden');
    },
    closeSync: function () {
      document.getElementById('sync-mask').classList.add('hidden');
      document.getElementById('sync-modal').classList.add('hidden');
    },
    exportJSON: function () {
      var data = JSON.stringify({ app:'cuoti-web', version:1, exportedAt:new Date().toISOString(), items:Store.list() }, null, 2);
      var blob = new Blob([data], {type:'application/json'});
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = '错题本备份_'+new Date().toISOString().slice(0,10)+'.json';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function(){URL.revokeObjectURL(url);},1000);
      this.toast('已导出备份文件');
    },
    importJSON: function (event) {
      var file = event.target.files[0]; if (!file) return;
      var self = this;
      var reader = new FileReader();
      reader.onload = function (e) {
        try {
          var obj = JSON.parse(e.target.result);
          var incoming = Array.isArray(obj.items) ? obj.items : (Array.isArray(obj)?obj:null);
          if (!incoming) { self.toast('文件格式不正确'); return; }
          var mode = confirm('点「确定」合并导入（保留现有）；点「取消」覆盖全部现有错题。');
          if (mode) {
            var merged = Store.list();
            incoming.forEach(function(it){
              if (!merged.some(function(x){return String(x.id)===String(it.id);})) merged.push(it);
            });
            Store.replaceAll(merged);
          } else {
            Store.replaceAll(incoming);
          }
          self.closeSync(); self.renderList();
          self.toast('已导入 '+incoming.length+' 道错题');
        } catch (err) { self.toast('导入失败：文件格式错误'); }
      };
      reader.readAsText(file);
      event.target.value = '';
    },

    /* ---------- 学科 / 人教版年级：自动判定 + 手动纠正 ---------- */
    resetClassify: function () {
      this.selectedSubject = ''; this.selectedGrade = ''; this.selectedTerm = '';
      this.classifyLocked = false; this._lastClassify = null;
      this.classifyHint = '录入或识别题干后会自动判定学科与年级（按人教版教材），点标签可手动修改。';
      this.renderChips();
    },

    renderChips: function () {
      var self = this;
      var sb = document.getElementById('f-subject-chips');
      if (sb) {
        var html = SUBJECTS_MAIN.map(function (x) {
          return '<button type="button" class="chip' + (self.selectedSubject === x ? ' on' : '') + '" onclick="App.setSubject(\'' + x + '\',true)">' + x + '</button>';
        }).join('');
        html += '<button type="button" class="chip' + (this.selectedSubject === '其他' ? ' on' : '') + '" onclick="App.setSubject(\'其他\',true)">其他</button>';
        sb.innerHTML = html;
      }
      var gb = document.getElementById('f-grade-chips');
      if (gb) {
        var h2 = GRADES.map(function (x) {
          return '<button type="button" class="chip' + (self.selectedGrade === x ? ' on' : '') + '" onclick="App.setGrade(\'' + x + '\',true)">' + x + '</button>';
        }).join('');
        h2 += '<span class="chip-sep"></span>' + GRADE_TERMS.map(function (t) {
          return '<button type="button" class="chip small' + (self.selectedTerm === t ? ' on' : '') + '" onclick="App.setTerm(\'' + t + '\')">' + t + '</button>';
        }).join('');
        gb.innerHTML = h2;
      }
      var hint = document.getElementById('classify-hint');
      if (hint) hint.innerHTML = this.classifyHint || '';
    },

    setSubject: function (sname, fromUser) {
      if (fromUser) {
        this.selectedSubject = (this.selectedSubject === sname) ? '' : sname;
        this.classifyLocked = !!this.selectedSubject;
        this.classifyHint = this.selectedSubject ? ('已手动指定学科：' + this.selectedSubject + '（不会被自动识别覆盖）')
                                                 : '已取消手动学科，录入题干后会自动重新判定。';
      } else {
        this.selectedSubject = sname;
      }
      this.renderChips();
    },
    setGrade: function (g, fromUser) {
      if (fromUser) {
        this.selectedGrade = (this.selectedGrade === g) ? '' : g;
        if (!this.selectedGrade) this.selectedTerm = '';
        this.classifyLocked = !!(this.selectedSubject && this.selectedGrade);
        this.classifyHint = this.selectedGrade ? ('已手动指定年级：' + this.selectedGrade + (this.selectedTerm || ''))
                                               : '已取消手动年级，录入题干后会自动重新判定。';
      }
      this.renderChips();
    },
    setTerm: function (t) {
      this.selectedTerm = (this.selectedTerm === t) ? '' : t;
      this.renderChips();
    },

    // 依据题干文本自动判定学科与分册；手动锁定后不再覆盖
    autoClassify: function () {
      var el = document.getElementById('f-question');
      if (!el || this.classifyLocked) return;
      var text = richHtmlToText(el.innerHTML);
      var src = (document.getElementById('f-source') || {}).value || '';
      var r = classifyQuestion(text + ' ' + src, '');
      this._lastClassify = { subject: r.subject, subjectConf: r.subjectConf, grade: r.grade,
                             term: r.term, gradeConf: r.gradeConf, at: Date.now() };
      var CONF = { high: '高', mid: '中', low: '低' };
      var parts = [];
      if (r.subject) {
        this.selectedSubject = r.subject;
        parts.push('学科：<b>' + esc(r.subject) + '</b>（置信' + (CONF[r.subjectConf] || '低') +
          (r.subjectHits.length ? '，命中「' + esc(r.subjectHits.slice(0, 3).join('、')) + '」' : '') + '）');
      }
      if (r.grade) {
        this.selectedGrade = r.grade;
        this.selectedTerm = r.term || '';
        parts.push('年级：<b>' + esc(r.grade) + (r.term ? esc(r.term) : '') + '</b>（置信' + (CONF[r.gradeConf] || '低') +
          (r.gradeHits.length ? '，命中「' + esc(r.gradeHits.slice(0, 3).join('、')) + '」' : '') + '）');
      }
      if (!parts.length) parts.push('暂未判定出学科与年级（题干文字太少），请点选标签');
      else if (!r.grade && r.subject === '化学') parts.push('人教版初中化学全在九年级，年级请按初三确认');
      else if (!r.grade && r.subject) parts.push('年级未判定，请点选年级');
      this.classifyHint = parts.join(' · ') +
        '<br>结果由本机词库按人教版教材推断，可能因教材版本 / 教学进度有偏差，点标签即可修改。';
      // 知识点标签为空时，用命中的单元词自动补 2-3 个
      var kn = document.getElementById('f-knowledge');
      if (kn && !kn.value.trim() && r.points && r.points.length) kn.value = r.points.slice(0, 3).join('、');
      this.renderChips();
    },

    // 强制按当前题干重算（清掉手动锁定）
    reclassify: function () {
      this.classifyLocked = false;
      this.selectedSubject = ''; this.selectedGrade = ''; this.selectedTerm = '';
      this.autoClassify();
      this.toast('已按题干重新判定');
    },

    initClassify: function () {
      var self = this;
      this.resetClassify();
      var q = document.getElementById('f-question');
      if (q) {
        var tm = null;
        q.addEventListener('input', function () {
          if (self.classifyLocked) return;
          clearTimeout(tm);
          tm = setTimeout(function () { self.autoClassify(); }, 700);
        });
        q.addEventListener('paste', function () {
          setTimeout(function () { if (!self.classifyLocked) self.autoClassify(); }, 250);
        });
      }
      var sf = document.getElementById('f-source');
      if (sf) sf.addEventListener('change', function () { if (!self.classifyLocked) self.autoClassify(); });
      this._bindCrop();
    },

    /* ---------- 启动 ---------- */
    loadFromQuery: function () {
      var params = new URLSearchParams(location.search);
      var editId = params.get('edit');
      if (editId) { this.edit(editId); }
    }
  };

  window.App = App;
  document.addEventListener('DOMContentLoaded', function(){ App.init(); });
})();

function esc(s) {
  return String(s==null?'':s).replace(/[&<>"']/g, function(c){
    return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
  });
}

/* 富文本 HTML 白名单清洗：只保留安全排版标签，剥离 script、事件属性、javascript 协议。
   题干由本人在本机录入，但仍做清洗，避免粘贴网页时带入危险脚本。 */
function sanitizeRichHtml(html) {
  var s = String(html == null ? '' : html);
  // 移除整个危险块
  s = s.replace(/<(script|style|iframe|object|embed|link|meta)[^>]*>[\s\S]*?<\/\1>/gi, '')
       .replace(/<script[^>]*\/?>/gi, '');
  // 移除所有 on* 事件属性、javascript: 协议、srcdoc
  s = s.replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
       .replace(/\s(srcdoc|href)\s*=\s*(["']?)\s*javascript:[\s\S]*?\2/gi, '')
       .replace(/javascript:/gi, '');
  // 移除 pt 之类无关属性，收敛 img 到仅 data:image（题目照片以 dataURL 存）
  s = s.replace(/<img([^>]*)>/gi, function (m, attrs) {
    var srcM = /\bsrc\s*=\s*(["'])(data:image\/[^"']+)\1/i.exec(attrs) || /\bsrc\s*=\s*(["'])(https?:\/\/[^"']+)\1/i.exec(attrs);
    var altM = /\balt\s*=\s*(["'])([^"']*)\1/i.exec(attrs);
    if (!srcM) {
      // 视觉模型留下的图形占位（无 src）：转为文字提示，避免页面出现裂图，也提醒用户手动补图
      var figM = /\bdata-fig\s*=\s*["']?(\d+)["']?/i.exec(attrs);
      if (figM) return '<span class="qfig-miss">［图形' + figM[1] + '：未取到图，可用「手动框选题中图形」补图' +
        (altM && altM[2] ? '（' + esc(altM[2]).slice(0, 30) + '）' : '') + '］</span>';
      return '';
    }
    // 题图允许 class="qfig"（题干内嵌图形样式），其余 class 一律丢弃
    var clsM = /\bclass\s*=\s*["'](qfig)["']/i.exec(attrs);
    return '<img src="' + srcM[2] + '"' + (altM ? ' alt="' + altM[2] + '"' : '') + (clsM ? ' class="' + clsM[1] + '"' : '') + '>';
  });
  // 标签白名单：保留常见排版标签，剥掉其余标签但保留其文字
  // 表格类标签放行（题目统计表 / 粘贴的网页题目），并保留 colspan、rowspan 结构属性
  s = s.replace(/<table[^>]*>/gi, '<table border="1" cellspacing="0" cellpadding="4" style="border-collapse:collapse;margin:8px auto">');
  s = s.replace(/<(td|th)(\s[^>]*)?>/gi, function (m, t, attrs) {
    var keep = '';
    var cm = /\bcolspan\s*=\s*"?(\d+)"?/i.exec(attrs || '');
    var rm = /\browspan\s*=\s*"?(\d+)"?/i.exec(attrs || '');
    if (cm) keep += ' colspan="' + cm[1] + '"';
    if (rm) keep += ' rowspan="' + rm[1] + '"';
    return '<' + t + keep + '>';
  });
  var allow = /^<\/?(b|strong|i|em|u|s|sub|sup|br|div|p|span|ul|ol|li|blockquote|font|img|table|thead|tbody|tr|td|th)(\s[^>]*)?\/?>$/i;
  s = s.replace(/<[^>]+>/g, function (tag) {
    if (allow.test(tag)) {
      // 对保留标签，收敛 style 只留颜色/字体粗细相关，去掉 position/url 等
      return tag.replace(/\sstyle\s*=\s*(["'])([^"']*)\1/ig, function (sm, q, css) {
        var safeCss = css.split(';').filter(function (rule) {
          return /^\s*(color|background-color|font-weight|font-style|text-decoration|font-size|border-collapse|border-spacing|margin|text-align)\s*:/i.test(rule) && !/url\(|expression|position/i.test(rule);
        }).join(';');
        return safeCss ? ' style="' + safeCss + '"' : '';
      }).replace(/\scolor\s*=\s*(["']?)[^"'\s>]+\1/ig, '');
    }
    return '';
  });
  return s.trim();
}

/* 视觉模型输出清洗：在通用白名单基础上，保留 span 的 class（frac/n/d）与分数结构 */
function sanitizeVisionHtml(html) {
  var s = sanitizeRichHtml(html);
  // sanitizeRichHtml 会保留 <span> 标签但可能清理 style；这里确保分数三件套的 class 存在
  // 由于通用清洗已保留 span 及其属性，通常无需额外处理；做一次兜底规范化
  s = s.replace(/<span\s+class=["']frac["']\s*>/gi, '<span class="frac">')
       .replace(/<span\s+class=["']n["']\s*>/gi, '<span class="n">')
       .replace(/<span\s+class=["']d["']\s*>/gi, '<span class="d">');
  // 视觉模型常把填空里的手写整数答案误套成分数（如 30/1、2/1）。
  // 初中题干分母为 1 的分数极罕见，统一规整为普通数字，避免题干出现 "30/1"。
  s = s.replace(/<span class="frac">\s*<span class="n">([^<]+)<\/span>\s*<span class="d">1<\/span>\s*<\/span>/g, '$1');
  return s;
}

/* 富文本 HTML → 纯文本（保留换行与块分隔），用于搜索与摘要 */
function richHtmlToText(html) {
  var s = String(html == null ? '' : html);
  s = s.replace(/<br\s*\/?>/gi, '\n')
       .replace(/<\/(div|p|li|blockquote|ul|ol)>/gi, '\n')
       .replace(/<[^>]+>/g, '')
       .replace(/&nbsp;/gi, ' ')
       .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&amp;/gi, '&')
       .replace(/&quot;/gi, '"').replace(/&#39;/gi, "'");
  return s;
}
