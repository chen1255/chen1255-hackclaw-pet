import type { MapIntelGuide } from '@shared/types';

/**
 * F-26: Structured Delta Force Map, Key-Room & Extraction Knowledge Base (RAG).
 * Covers all 6 maps with high-value key rooms, extraction rules, gear thresholds, and Hackclaw tips.
 */
export const MAP_INTEL_GUIDES: MapIntelGuide[] = [
  {
    mapId: 'dam',
    mapName: '零号大坝',
    aliases: ['大坝', '零号'],
    difficulty: '新手友好 · 跑刀摸金首选',
    gearThresholds: '常规无门槛 · 机密 11.25 万',
    keyRooms: [
      {
        name: '行政楼东楼经理室',
        tier: 'S',
        lootHighlight: '双保险柜 + 电脑桌大红高发（非洲之心/呼吸机）',
        tip: '机密大坝最香钥匙房，开局 1 号位优先抢冲，搜完立刻转撤。',
      },
      {
        name: '变电站技术室',
        tier: 'S',
        lootHighlight: '保险柜 + 桌面高价值电子器件 / 显卡',
        tip: '单排鼠鼠性价比极高，离地下密码门近，摸完顺路开密码门。',
      },
      {
        name: '行政楼西楼调控房',
        tier: 'A',
        lootHighlight: '武器箱 + 桌面金/红藏品',
        tip: '注意二楼走廊老六架枪，进门先用骇爪信号破译器扫楼。',
      },
      {
        name: '水泥厂办公室',
        tier: 'B',
        lootHighlight: '工具柜 + 保险箱，低竞争稳回本',
        tip: '西侧出生跑刀必摸，打不过行政楼时稳稳保底。',
      },
    ],
    extractions: [
      { name: '河滩 / 军营常规撤离点', condition: '出生点对角免费开放，倒计时 10 秒', risk: '中' },
      { name: '付费撤离点（大坝底部）', condition: '支付哈夫币开启，适合满包速溜', risk: '低' },
      { name: '拉闸撤离（行政楼外闸门）', condition: '拉闸后全图广播，易引猛攻哥蹲守', risk: '高' },
    ],
    hackclawTip: '进行政楼前先开信号破译器扫最近 3 名敌人轨迹；遇到拐角老六先甩数据飞刀沉默其技能再补枪！',
  },
  {
    mapId: 'layali',
    mapName: '长弓溪谷',
    aliases: ['长弓', '溪谷'],
    difficulty: '中远距离交火 · 视距开阔',
    gearThresholds: '常规无门槛 · 机密 18.75 万',
    keyRooms: [
      {
        name: '钻石皇后酒店国王房',
        tier: 'S',
        lootHighlight: '顶配保险柜 + 桌面顶级大红（非洲之心/呼吸机/名贵藏品）',
        tip: '酒店核心必争之地，机密场建议满编或带烟雾弹速摸速撤。',
      },
      {
        name: '雷达站无人机平台室',
        tier: 'A',
        lootHighlight: '军用电子件 + 高价值医疗/航材',
        tip: '制高点视野极好，撤离前注意山下狙击手架点。',
      },
      {
        name: '蓝港码头仓库',
        tier: 'B',
        lootHighlight: '中型物资箱 + 稳定紫金保底',
        tip: '跑刀路线顺路搜，避开酒店正面绞肉机。',
      },
    ],
    extractions: [
      { name: '地图对角常规撤离点', condition: '免费开放，注意沿途草丛狙击老六', risk: '中' },
      { name: '右下角丢包撤离点', condition: '不背背包即可直接撤离（胸挂+安全箱带出）', risk: '低' },
      { name: '火车撤离点', condition: '拉闸呼叫装甲列车，停靠后限时登车', risk: '高' },
    ],
    hackclawTip: '溪谷草丛老六极多，路过酒店外围和撤离点前必开破译器扫热区，别直接大马路干跑！',
  },
  {
    mapId: 'brakkesh',
    mapName: '巴克什',
    aliases: ['巴别塔'],
    difficulty: '高强度巷战 + 巴别塔顶楼博弈',
    gearThresholds: '机密 18.75 万 · 绝密 55 万',
    keyRooms: [
      {
        name: '巴别塔顶楼总裁/核心机房',
        tier: 'S',
        lootHighlight: '高爆率大红藏品 + 顶级配件箱',
        tip: '高风险高回报，需要提前听脚步卡好电梯与楼梯口。',
      },
      {
        name: '博物馆展厅珍品室',
        tier: 'S',
        lootHighlight: '古董/艺术品大红 + 保险柜',
        tip: '绝密场极易出大红，适合猛攻队清场后统一分赃。',
      },
      {
        name: '老浴场密码房周边',
        tier: 'A',
        lootHighlight: '顺路密码门 + 医疗物资',
        tip: '离丢包撤非常近，摸到单格大红塞保险直接丢包走人。',
      },
    ],
    extractions: [
      { name: '老浴场附近丢包撤', condition: '卸下背包即可快速撤离，鼠鼠最爱', risk: '中' },
      { name: '巴别塔直升机拉闸撤', condition: '需完成塔内拉闸且守点等待', risk: '高' },
      { name: '博士护送/特定条件撤', condition: '完成局内指定任务后解锁', risk: '高' },
    ],
    hackclawTip: '巷战和巴别塔多层建筑最发挥骇爪优势——破译器能直接区分楼上楼下敌踪，闪光无人机清拐角神器！',
  },
  {
    mapId: 'space',
    mapName: '航天基地',
    aliases: ['航天'],
    difficulty: '高配猛攻天堂 · 撤离竞争激烈',
    gearThresholds: '机密 18.75 万 · 绝密 55 万',
    keyRooms: [
      {
        name: '核心区总裁室',
        tier: 'S',
        lootHighlight: '全图最高大红产出（非洲之心/卫星锅/显卡）',
        tip: '几乎每把都有六套猛攻队抢点，进屋先封烟防穿门。',
      },
      {
        name: '组装室二楼密码/钥匙区',
        tier: 'S',
        lootHighlight: '桌面高概率刷卫星锅与高阶航天器材',
        tip: '牢二复活点直接开摸，出红立马塞安全箱。',
      },
      {
        name: '黑室 / 蓝室资料间',
        tier: 'A',
        lootHighlight: '加密硬盘 + 高阶电子物资',
        tip: '打完中控桥后顺手收割，回本极稳。',
      },
    ],
    extractions: [
      { name: '双闸撤离（离心室/蓝室等拉闸点）', condition: '拉闸后全图警报，桥头与核心区周边极易遇堵桥/劝架队', risk: '高' },
      { name: '飞升者任务撤离', condition: '开局中期接取飞升者行动并坚守发射区，待火箭升空全队撤离', risk: '高' },
      { name: '水平试车间丢包撤离', condition: '机密限 3 人 / 绝密仅 1 人，须卸下背包，仅适合跑刀或已把大红塞进安全箱时保底', risk: '中' },
    ],
    hackclawTip: '航天中控桥与核心区死角多，过桥前开破译器确认对岸人数；只有大红已经塞进安全箱、没把握打拉闸架时才考虑丢包撤，背着火箭燃料等大体积大红切忌走丢包！',
  },
  {
    mapId: 'prison',
    mapName: '潮汐监狱',
    aliases: ['监狱', '潮汐'],
    difficulty: '密闭室内近战 · 脚步声混杂',
    gearThresholds: '绝密高压对抗（建议四/五级甲 + 高穿透弹）',
    keyRooms: [
      {
        name: '行政区典狱长办公室',
        tier: 'S',
        lootHighlight: '高阶保险柜 + 潮汐监狱专属顶级大红「海洋之泪」',
        tip: '行政区一楼楼梯拐角就是密码门，顺路一起收。',
      },
      {
        name: '医疗禁闭室',
        tier: 'A',
        lootHighlight: '呼吸机等顶级医疗大红高发',
        tip: '近距离交火多，推荐高射速冲锋枪或短管突击步枪。',
      },
    ],
    extractions: [
      { name: '码头 / 地下通道拉闸撤', condition: '需启动对应闸门并守候开启', risk: '高' },
      { name: '外围隐蔽撤离点', condition: '满足负重或无背包条件快速撤离', risk: '中' },
    ],
    hackclawTip: '室内上下多层脚步极易误判，骇爪静步+破译器追踪路线能让你精准抓死卡楼梯的老六！',
  },
  {
    mapId: 'az3',
    mapName: 'AZ3核电站',
    aliases: ['核电站', 'az3', 'AZ3'],
    difficulty: '新地图高危区 · 工业掩体密集',
    gearThresholds: '机密 / 绝密高阶战备（建议带高穿弹与足量回复）',
    keyRooms: [
      {
        name: '主控室 / 反应堆核心机房',
        tier: 'S',
        lootHighlight: '顶级能源/工业大红与加密元件',
        tip: '视野纵深大，进出注意架枪位和工业管道高点。',
      },
      {
        name: '海水处理区西侧密码房',
        tier: 'A',
        lootHighlight: '独栋玻璃房间密码门，顺路高性价比搜刮',
        tip: '进门前先清周边玻璃外视野，别站门口当活靶子。',
      },
    ],
    extractions: [
      { name: '外围工业区常规/条件撤', condition: '按局内标识前往，提前留足转移时间', risk: '中' },
      { name: '核心区拉闸撤离', condition: '动静大、易引周边队伍劝架', risk: '高' },
    ],
    hackclawTip: '核电站工业结构复杂、玻璃房易暴露视野，善用闪光巡飞器探路+数据飞刀封走位！',
  },
];

/**
 * Retrieve relevant map / key-room / extraction guides for RAG & tool queries (F-26).
 */
export function searchMapKnowledge(query: string): MapIntelGuide[] {
  const q = query.trim().toLowerCase();
  if (!q) return MAP_INTEL_GUIDES;

  const exactMap = MAP_INTEL_GUIDES.filter(
    (m) =>
      m.mapName.toLowerCase().includes(q) ||
      q.includes(m.mapName.toLowerCase()) ||
      m.aliases.some((a) => q.includes(a.toLowerCase()) || a.toLowerCase().includes(q)),
  );
  if (exactMap.length > 0) return exactMap;

  const keywordMatched = MAP_INTEL_GUIDES.filter(
    (m) =>
      m.keyRooms.some(
        (k) => k.name.toLowerCase().includes(q) || k.lootHighlight.toLowerCase().includes(q),
      ) ||
      m.extractions.some(
        (e) => e.name.toLowerCase().includes(q) || e.condition.toLowerCase().includes(q),
      ) ||
      m.hackclawTip.toLowerCase().includes(q),
  );
  return keywordMatched.length > 0 ? keywordMatched : MAP_INTEL_GUIDES.slice(0, 3);
}
