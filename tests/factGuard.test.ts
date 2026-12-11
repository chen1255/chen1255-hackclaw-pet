import { describe, expect, it } from 'vitest';

import { FACT_RULES, factViolationCodes, hasFactViolation } from '../scripts/factGuard';

/**
 * 事实硬拦截规则自检：既要拦住本轮审计确认的错误，也绝不能误杀正确表述
 * （尤其是入场战备门槛与"嘉豪从来不是贬义词"这类否定式说明）。
 */
describe('factGuard 硬拦截规则', () => {
  it('规则集非空且 code 唯一', () => {
    expect(FACT_RULES.length).toBeGreaterThanOrEqual(15);
    const codes = FACT_RULES.map((r) => r.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('拦截已删除的三条编造语录', () => {
    expect(factViolationCodes('还吃！收你们来了！')).toContain('removed_quote_haichi');
    expect(factViolationCodes('这把直接拍上赛季安全箱宣传片')).toContain('removed_quote_safebox_ad');
    expect(factViolationCodes('诶，怎么触发检视了？')).toContain('removed_quote_inspect');
  });

  it('拦截静态报价，但放行入场战备门槛', () => {
    expect(hasFactViolation('海洋之泪约 2700 万，高于非洲之心')).toBe(true);
    expect(hasFactViolation('六套满改红弹百万起步')).toBe(true);
    expect(hasFactViolation('显卡价值才三十多万')).toBe(true);
    // 战备门槛是入场条件不是物价，必须放行
    expect(hasFactViolation('机密大坝门槛十一万二千五')).toBe(false);
    expect(hasFactViolation('潮汐监狱七十八万门槛，六套满改红弹那套成本另算')).toBe(false);
    expect(hasFactViolation('绝密巴克什 55 万、航天 60 万')).toBe(false);
  });

  it('拦截过时机制：列车 3 分钟、雷达屏蔽区、检视自动触发', () => {
    expect(factViolationCodes('拉闸后 1 分钟开门，上车再等 3 分钟发车')).toContain('train_wait_3min');
    expect(factViolationCodes('雷达站是信号屏蔽区，进去地图会花')).toContain('radar_jammer_zone');
    // "已移除"的历史说明是正确表述，必须放行
    expect(hasFactViolation('S11 起雷达站信号屏蔽区已移除')).toBe(false);
    expect(factViolationCodes('你拿起来居然自动转动作了')).toContain('inspect_auto_trigger');
  });

  it('拦截张冠李戴：花来/得吃/林树/嘉豪/牙医/老太掉落', () => {
    expect(factViolationCodes('花来是苏醒发明的词')).toContain('hualai_invented_by_suxing');
    expect(factViolationCodes('得吃是老飞宇专属口头禅')).toContain('dechi_exclusive');
    expect(factViolationCodes('林树科研改枪到位')).toContain('linshu_research_signature');
    expect(factViolationCodes('嘉豪就是骂人的词')).toContain('jiahao_derogatory');
    expect(factViolationCodes('牙医指的是牧羊人')).toContain('yayi_wrong_owner');
    expect(factViolationCodes('打死超雄老太必掉老太头')).toContain('laotai_drop_wrong');
  });

  it('嘉豪否定式说明与反向夺舍绑定关系不被误杀', () => {
    expect(hasFactViolation('官方表态"嘉豪从来不是贬义词"')).toBe(false);
    expect(hasFactViolation('这词现在早就不算骂人了')).toBe(false);
    // 「我帅得要命」正是反向夺舍的收尾台词
    expect(factViolationCodes('它不是反向夺舍的玩法梗')).toContain('handsome_not_duoshe');
  });

  it('拦截大沙匕占格、超雄老太刷新、非洲之心必出、八宝粥伪机制', () => {
    expect(factViolationCodes('注意步战车模型不是 2×3')).toContain('dashabi_slot_wrong');
    expect(factViolationCodes('德穆兰固定在发射区高台')).toContain('demulan_fixed_spawn');
    expect(factViolationCodes('打死老太必出非洲之心')).toContain('africa_heart_guaranteed');
    expect(factViolationCodes('聊天框输入八宝粥会自动替换')).toContain('babaozhou_fake_mechanism');
  });

  it('拦截 AZ3 超临界的三个新翻车点：缩圈 / 单闸 / 12月18日', () => {
    // 官方口径是辐射区持续扩散扩大，不是缩圈
    expect(factViolationCodes('超临界辐射圈会越缩越小，最后只剩中心')).toContain(
      'az3_supercritical_shrinking_circle',
    );
    // 主楼二号控制室、主楼对面餐厅两个闸点任选其一
    expect(factViolationCodes('超临界只有一个闸，必须抢指定闸点')).toContain(
      'az3_supercritical_single_gate',
    );
    // 12 月 18 日才开是二手错报（还配了 2027 年这种错年份）
    expect(factViolationCodes('超临界 12 月 18 日才开门，持续到 2027 年 1 月')).toContain(
      'az3_supercritical_dec18',
    );
    // 正确表述必须放行
    expect(hasFactViolation('超临界辐射区从乏燃料厂或海水处理区起，持续往外扩散')).toBe(false);
    expect(hasFactViolation('主楼二号控制室和对面餐厅两个闸点任选一个开')).toBe(false);
  });

  it('拦截纵横巅峰赛的旧爆料与反着说的损耗机制', () => {
    expect(factViolationCodes('纵横巅峰赛 11 月 5 日就上线了')).toContain('peak_league_early_nov');
    expect(factViolationCodes('巅峰赛死了照样掉装备，跟正常局一样')).toContain(
      'peak_league_gear_loss',
    );
    // 正确说法：12 月 11 日开赛、装备原样返还
    expect(hasFactViolation('纵横巅峰赛 12 月 11 日开，带入装备对局结束原样返还')).toBe(false);
    expect(hasFactViolation('巅峰赛不会掉装备，只有门票和捡的东西带不走')).toBe(false);
  });

  it('拦截把德穆艳当成游戏内干员 / 把国服 S12 说成 11 月 10 日', () => {
    expect(factViolationCodes('德穆艳是这赛季的新干员，有官方语音')).toContain(
      'demuyan_as_in_game_voice',
    );
    expect(factViolationCodes('国服 11 月 10 日更新的 S12')).toContain('s12_cn_start_date');
    // 玩家二创 + 官方请真人 cos 的说明必须放行；台服 11 月 10 日也不算错
    expect(hasFactViolation('德穆艳是玩家二创，12 月官方请刘晓艳本人到场 Cos')).toBe(false);
    expect(hasFactViolation('台服/国际服是 11 月 10 日更新')).toBe(false);
  });

  it('拦截把天际港当成摸金图、以及一发导弹就掀浪的说法', () => {
    expect(factViolationCodes('天际港也有密码门，可以摸金出大红')).toContain('zenith_port_loot_map');
    expect(factViolationCodes('天际港打一发制导导弹就触发巨浪')).toContain(
      'zenith_port_riptide_one_missile',
    );
    // 正确说法必须放行
    expect(hasFactViolation('天际港是全面战场图，没有密码门、不能摸金')).toBe(false);
    expect(hasFactViolation('C 点阶段累计打两发制导导弹才触发巨浪')).toBe(false);
  });

  it('拦截把「屹立不倒」讲成普通刚枪模式', () => {
    expect(factViolationCodes('屹立不倒可以带枪穿装备进去')).toContain('yilibudao_carry_gear');
    expect(factViolationCodes('掉下去不算死，也不扣分')).toContain('yilibudao_fall_free');
    expect(factViolationCodes('屹立不倒开局就能直接放大招')).toContain('yilibudao_ult_free');
    // 正确规则必须放行
    expect(hasFactViolation('屹立不倒只能选威龙或深蓝，靠技能和近战刀打')).toBe(false);
    expect(hasFactViolation('掉出屋顶就算淘汰，对面直接加一分')).toBe(false);
    expect(hasFactViolation('开场大招是锁的，威龙吃一个箱子、深蓝吃两个才解锁')).toBe(false);
  });

  it('拦截把 AN94 说成 1800 射速泼水枪', () => {
    expect(factViolationCodes('AN94 1800 射速，按住扫射就完事了')).toContain('an94_sustained_1800');
    expect(factViolationCodes('AN-94 高射速适合泼水压制')).toContain('an94_sustained_1800');
    // 正确说法必须放行
    expect(hasFactViolation('AN94 前两发 1800，之后掉到 600，得两连发点着打')).toBe(false);
  });

  it('入场门槛带"准入价值/战备上限"时不算静态报价', () => {
    expect(hasFactViolation('超临界是行动等级 30 级 + 准入价值 60 万哈夫币')).toBe(false);
    expect(hasFactViolation('巅峰赛战备上限 250 万，头甲弹最高五级')).toBe(false);
    // 真正的物价仍然要拦
    expect(hasFactViolation('这把枪价格约 28 万')).toBe(true);
  });

  it('干净语料不触发任何规则', () => {
    const clean = [
      '林树那句必须安排上——「威风的龙（微波炉）！到！！」气势直接拉满。',
      '花来源自红狼典藏皮肤蚀金玫瑰开大捏玫瑰的动画，别说是苏醒发明的。',
      '列车拉闸后 1 分钟开门，再 5 分钟发车，合计 6 分钟倒计时。',
      '海洋之泪价格我不报死数，以游戏内交易行为准。',
      'S11 起普通难度能钓鱼，找老乔领鱼竿，别攻击他。',
      '巴克什接最终任务会全图广播位置，开双向追猎，互相暴露大致方位。',
      '超临界里常规撤离点全关，只能拉闸，两个闸点任选一个。',
    ];
    for (const text of clean) {
      expect(factViolationCodes(text)).toEqual([]);
    }
  });
});
