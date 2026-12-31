import type { Element5 } from "@/lib/elementColors";
import type * as VISUAL_ICONS from "./visualIcons";

/**
 * 每課的開場圖解(Hector 2026-10-31:圖先行;圖示一望就知屬性,配淺白口訣)。
 * memo 必須逐字取自該課課文(test/lesson-visual.test.mjs 逐條核對),不得自創。
 * book: 課文該段明言出自《天眼風水師》;其餘頁面標「未校」。
 * 新課必須同時加一條,否則測試紅。寫法見 docs/lesson-template.md。
 */
export type VisualPos = "東南" | "南" | "西南" | "東" | "中" | "西" | "東北" | "北" | "西北";
/** grid9 九宮(上南下北)· ring 循環 · steps 先後步驟 · versus 兩兩相對 · stack 由上而下 · set 並列 */
export type VisualForm = "grid9" | "ring" | "steps" | "versus" | "stack" | "set";
export interface VisualItem {
  /** 圖示與字符二選一 */
  icon?: keyof typeof VISUAL_ICONS;
  mark?: string;
  /** 課文有配五行才填,決定顏色 */
  el?: Element5;
  /** 只用於 grid9 */
  pos?: VisualPos;
  label: string;
  memo: string;
  book?: true;
}
export interface LessonVisualSpec {
  form: VisualForm;
  items: VisualItem[];
}

export const LESSON_VISUALS: Record<string, LessonVisualSpec> = {
  "hetu-luoshu": {
    form: "versus",
    items: [
      { icon: "Waves", label: "河圖", memo: "黃河浮出一匹龍馬" },
      { icon: "Turtle", label: "洛書", memo: "洛水浮出一隻神龜" },
      { mark: "55", label: "河圖講生成", memo: "河圖積數五十五" },
      { mark: "45", label: "洛書講運行", memo: "洛書積數四十五" },
    ],
  },
  "basics": {
    form: "ring",
    items: [
      { icon: "TreePine", el: "木", label: "木生火", memo: "木主生發(向上向外)" },
      { icon: "Flame", el: "火", label: "火生土", memo: "火主炎上(熱烈)" },
      { icon: "Mountain", el: "土", label: "土生金", memo: "土主承載(穩定)" },
      { icon: "Coins", el: "金", label: "金生水", memo: "金主收斂(向下向內)" },
      { icon: "Droplets", el: "水", label: "水生木", memo: "水主潤下(流動)" },
    ],
  },
  "xiantian-houtian-bagua": {
    form: "grid9",
    items: [
      { mark: "☴", pos: "東南", label: "巽長女", memo: "初爻巽為長女" },
      { mark: "☲", pos: "南", label: "離中女", memo: "中爻離為中女" },
      { mark: "☷", pos: "西南", label: "坤母親", memo: "三爻純陰的坤是母親", book: true },
      { mark: "☳", pos: "東", label: "震長男", memo: "在初爻(最下)為震" },
      { mark: "五", pos: "中", label: "後天中宮", memo: "中宮為五" },
      { mark: "☱", pos: "西", label: "兌少女", memo: "上爻兌為少女" },
      { mark: "☶", pos: "東北", label: "艮少男", memo: "在上爻為艮,是少男" },
      { mark: "☵", pos: "北", label: "坎中男", memo: "在中爻為坎,是中男" },
      { mark: "☰", pos: "西北", label: "乾父親", memo: "三爻純陽的乾是父親", book: true },
    ],
  },
  "yixue-yuanliu": {
    form: "set",
    items: [
      { icon: "MessageCircle", label: "說話", memo: "言談取法於卦爻之辭" },
      { icon: "Footprints", label: "行動", memo: "行動取法於變化之理" },
      { icon: "Hammer", label: "造器物", memo: "制器取法於卦象的啟發" },
      { icon: "Dices", label: "占卜", memo: "占卜只居其一" },
    ],
  },
  "hetu-shuli": {
    form: "grid9",
    items: [
      { mark: "二七", el: "火", pos: "南", label: "火", memo: "地二生火，天七成之" },
      { mark: "三八", el: "木", pos: "東", label: "木", memo: "天三生木，地八成之" },
      { mark: "五十", el: "土", pos: "中", label: "土", memo: "天五生土，地十成之" },
      { mark: "四九", el: "金", pos: "西", label: "金", memo: "地四生金，天九成之" },
      { mark: "一六", el: "水", pos: "北", label: "水", memo: "天一生水，地六成之" },
    ],
  },
  "jiugong-suji": {
    form: "grid9",
    items: [
      { mark: "4", el: "木", pos: "東南", label: "木綠", memo: "雙肩是四與二" },
      { mark: "9", el: "火", pos: "南", label: "火紅", memo: "頭上戴著九" },
      { mark: "2", el: "土", pos: "西南", label: "土黃", memo: "四二為肩" },
      { mark: "3", el: "木", pos: "東", label: "木綠", memo: "左手是三" },
      { mark: "5", el: "土", pos: "中", label: "土黃", memo: "中央是五" },
      { mark: "7", el: "金", pos: "西", label: "金白", memo: "右手是七" },
      { mark: "8", el: "土", pos: "東北", label: "土黃", memo: "雙足是八與六" },
      { mark: "1", el: "水", pos: "北", label: "水黑", memo: "腳下踩著一" },
      { mark: "6", el: "金", pos: "西北", label: "金白", memo: "八六為足" },
    ],
  },
  "tiyong": {
    form: "versus",
    items: [
      { mark: "體", label: "先天為體", memo: "講的是世界本來的樣子" },
      { mark: "用", label: "後天為用", memo: "講的是世界運行的樣子" },
      { icon: "WalletCards", label: "起手牌", memo: "先天是已經發定的牌" },
      { icon: "Hand", label: "打法", memo: "後天是手中的打法" },
    ],
  },
  "ganzhi-suji": {
    form: "grid9",
    items: [
      { mark: "辰", el: "土", pos: "東南", label: "春末土", memo: "辰為水庫" },
      { mark: "丙丁", el: "火", pos: "南", label: "夏火", memo: "丙、丁居南,屬火" },
      { mark: "未", el: "土", pos: "西南", label: "夏末土", memo: "未為木庫" },
      { mark: "甲乙", el: "木", pos: "東", label: "春木", memo: "甲、乙居東,屬木" },
      { mark: "戊己", el: "土", pos: "中", label: "中土", memo: "戊、己屬土,不歸任何一方" },
      { mark: "庚辛", el: "金", pos: "西", label: "秋金", memo: "庚、辛居西,屬金" },
      { mark: "丑", el: "土", pos: "東北", label: "冬末土", memo: "丑為金庫" },
      { mark: "壬癸", el: "水", pos: "北", label: "冬水", memo: "壬、癸居北,屬水" },
      { mark: "戌", el: "土", pos: "西北", label: "秋末土", memo: "戌為火庫" },
    ],
  },
  "sanyuan-minggua": {
    form: "steps",
    items: [
      { icon: "CalendarDays", label: "年份相加", memo: "把出生公曆年的四個數字逐位相加" },
      { icon: "Calculator", label: "男減女加", memo: "男命以十一減 S,女命以 S 加四" },
      { icon: "House", label: "遇五寄宮", memo: "男五寄二女寄八" },
    ],
  },
  "bazi-yueling": {
    form: "steps",
    items: [
      { icon: "CalendarDays", label: "查月令", memo: "先查出生月的地支五行" },
      { icon: "Swords", label: "找剋制", memo: "再找剋它的那一行" },
      { icon: "Search", label: "對年月", memo: "最後對照地支表" },
      { icon: "History", label: "驗舊年", memo: "翻查自己過往明顯順利與明顯不順的年份" },
    ],
  },
  "ganzhi-li": {
    form: "set",
    items: [
      { icon: "Moon", label: "陰曆看月", memo: "初一是朔日，十五前後月圓" },
      { icon: "Sun", label: "陽曆看日", memo: "依地球繞太陽的回歸週期而行" },
      { mark: "節", label: "干支曆看節", memo: "遇到節，就換月份" },
    ],
  },
  "reading-gua": {
    form: "set",
    items: [
      { icon: "Layers", label: "卦名", memo: "先認上下卦,再看整卦叫什麼名字" },
      { icon: "ScrollText", label: "卦辭", memo: "卦辭是對整卦的總判斷" },
      { icon: "ListOrdered", label: "爻辭", memo: "從初爻(最下)到上爻(最上)" },
      { icon: "Footprints", label: "大象", memo: "把卦義轉成行動建議的橋樑" },
    ],
  },
  "asking": {
    form: "set",
    items: [
      { mark: "一", label: "一事一占", memo: "一次只問一件事" },
      { icon: "Target", label: "問得具體", memo: "這份 offer 該不該接" },
      { icon: "HeartHandshake", label: "心要誠", memo: "不義不占,戲不占" },
      { icon: "Ban", label: "不瀆卦", memo: "不反覆問同一件事" },
    ],
  },
  "interpreting": {
    form: "stack",
    items: [
      { icon: "MapPin", label: "本卦現狀", memo: "本卦卦辭與動爻爻辭為主(七成)" },
      { icon: "TrendingUp", label: "變卦趨向", memo: "變卦為輔(兩成)" },
      { icon: "Route", label: "互卦過程", memo: "互卦看過程(一成)" },
      { icon: "FlipVertical2", label: "錯綜反看", memo: "錯綜作驗證" },
    ],
  },
  "xiaoliuren": {
    form: "ring",
    items: [
      { icon: "Mountain", label: "大安", memo: "靜止、心安" },
      { icon: "CloudFog", label: "留連", memo: "主拖延、糾纏" },
      { icon: "Zap", label: "速喜", memo: "主時機已到" },
      { icon: "MessageCircleWarning", label: "赤口", memo: "赤口提醒慎言" },
      { icon: "House", label: "小吉", memo: "有歸宿、有著落之意" },
      { icon: "CircleDashed", label: "空亡", memo: "空亡提醒勿強求" },
    ],
  },
  "hunpei": {
    form: "steps",
    items: [
      { icon: "Hand", label: "認掌圖", memo: "把手掌想像成一張攤開的地圖" },
      { icon: "CalendarDays", label: "找月位", memo: "正月定位在寅,二月定位在卯" },
      { icon: "Footprints", label: "數日子", memo: "出生日數幾多便順時針數幾格" },
      { icon: "Compass", label: "看兩端", memo: "連同其延長線兩端的方位" },
      { icon: "HeartHandshake", label: "看真人", memo: "回到兩個真實的人如何相處" },
    ],
  },
  "meihua-qigua": {
    form: "steps",
    items: [
      { icon: "CalendarDays", label: "求上卦", memo: "年數加月數加日數,總和除以八" },
      { icon: "Clock", label: "求下卦", memo: "年數加月數加日數再加時數,總和除以八" },
      { icon: "Zap", label: "求動爻", memo: "同樣是年月日時四數之和,除以六" },
      { icon: "RefreshCw", label: "得變卦", memo: "陽爻變陰,陰爻變陽" },
    ],
  },
  "meihua-waiying": {
    form: "set",
    items: [
      { icon: "Ear", label: "聽諧音", memo: "桃者，逃也" },
      { icon: "TreeDeciduous", label: "看形狀", memo: "桃樹有根，根深植於土" },
      { icon: "Flower2", label: "推事理", memo: "花開得好看，枝因花而被折" },
      { icon: "Compass", label: "定方位", memo: "依掌中訣的地支方位，未居南偏西" },
    ],
  },
  "liuyao-rumen": {
    form: "steps",
    items: [
      { icon: "Coins", label: "搖硬幣", memo: "搖六次，每次得一爻" },
      { icon: "Calculator", label: "計分數", memo: "背作三分，字作兩分" },
      { icon: "ArrowUp", label: "疊六爻", memo: "成卦永遠由下往上數" },
      { icon: "RefreshCw", label: "翻動爻", memo: "老陽變陰，老陰變陽" },
      { icon: "Tags", label: "裝上標籤", memo: "為每一爻安上六神、配上六親" },
    ],
  },
  "liuyao-jinjie": {
    form: "set",
    items: [
      { icon: "House", label: "父母", memo: "生我父母" },
      { icon: "Baby", label: "子孫", memo: "我生子孫" },
      { icon: "Landmark", label: "官鬼", memo: "克我官鬼" },
      { icon: "Coins", label: "妻財", memo: "我克妻財" },
      { icon: "Users", label: "兄弟", memo: "同我兄弟" },
    ],
  },
  "chenggu": {
    form: "steps",
    items: [
      { mark: "年", label: "年骨重", memo: "年骨重按出生年的干支查表" },
      { mark: "月", label: "月骨重", memo: "月骨重按農曆出生月份查表" },
      { mark: "日", label: "日骨重", memo: "日骨重按農曆出生日查表" },
      { mark: "時", label: "時骨重", memo: "時骨重按出生時辰查表" },
      { icon: "Scale", label: "加總", memo: "四數相加，得出總骨重" },
      { icon: "ScrollText", label: "讀稱骨歌", memo: "斷語只是一個參考", book: true },
    ],
  },
  "liunian-dizhi": {
    form: "steps",
    items: [
      { icon: "Ruler", label: "定喜忌", memo: "未定此尺，流年無從談起" },
      { mark: "支", label: "看地支", memo: "以地支為主，天干為輔", book: true },
      { mark: "干", label: "參天干", memo: "天干與地支同向，吉凶的程度加深" },
    ],
  },
  "zhangzhong-jue": {
    form: "grid9",
    items: [
      { mark: "午", el: "火", pos: "南", label: "中指尖", memo: "午居中指之端" },
      { mark: "卯", el: "木", pos: "東", label: "食指", memo: "寅卯辰巳沿食指而上" },
      { icon: "Hand", pos: "中", label: "掌中", memo: "時辰方位,盡在掌中" },
      { mark: "酉", el: "金", pos: "西", label: "無名小指", memo: "未申酉戌沿無名指、小指而下" },
      { mark: "子", el: "水", pos: "北", label: "中指根", memo: "以中指根部為子" },
    ],
  },
  "ziwu-jue": {
    form: "steps",
    items: [
      { mark: "子", el: "水", label: "壓子位", memo: "以左手大拇指，壓住右手無名指的根部" },
      { mark: "午", label: "捏午位", memo: "右手拇指的指尖，捏住右手中指的指尖" },
      { icon: "Hand", label: "包四指", memo: "左手其餘四指放鬆，包住右手的四指" },
    ],
  },
  "fengshui-yuanli": {
    form: "steps",
    items: [
      { icon: "Wind", label: "空曠", memo: "曠野裡的風，一般不構成風煞", book: true },
      { icon: "FoldHorizontal", label: "收窄", memo: "通道越窄，流速越快" },
      { icon: "Tornado", label: "成煞", memo: "擠壓越大，風越強，煞氣越重" },
      { icon: "Shield", label: "處理", memo: "封堵、遮擋、繞行" },
    ],
  },
  "sanyuan-jiuyun": {
    form: "ring",
    items: [
      { mark: "上", label: "上元", memo: "一、二、三運為上元" },
      { mark: "中", label: "中元", memo: "四、五、六運為中元" },
      { mark: "下", label: "下元", memo: "二〇二四年起正式進入下元第九運" },
    ],
  },
  "jiugong-nengliang": {
    form: "versus",
    items: [
      { icon: "Mountain", el: "火", label: "砂", memo: "向上的、大的、像火的，是砂" },
      { icon: "Waves", el: "水", label: "水", memo: "向下的、低窪的、像水的，是水" },
      { icon: "ArrowUp", label: "小於五", memo: "一二三四喜砂" },
      { icon: "ArrowDown", label: "大於五", memo: "六七八九喜水" },
    ],
  },
  "kan-gong": {
    form: "set",
    items: [
      { mark: "☵", el: "水", label: "坎卦", memo: "一陽居中、陷於二陰之間" },
      { icon: "Droplets", el: "水", label: "低陷", memo: "水往低處流，低處便是坎" },
      { icon: "Turtle", label: "玄武", memo: "其性主靜、主藏、主靠" },
      { icon: "Snowflake", label: "冬", memo: "冬的道理是收藏" },
      { icon: "VolumeX", label: "宜靜", memo: "安靜、穩定、低調的用途與坎宮相宜" },
    ],
  },
  "li-gong": {
    form: "set",
    items: [
      { mark: "☲", el: "火", label: "南方火", memo: "離九位，五行為火", book: true },
      { icon: "Sun", label: "明", memo: "它主明，主照、主辨別" },
      { icon: "User", label: "頭位", memo: "離宮正居頭部的位置" },
      { icon: "Flame", el: "火", label: "忌疊火", memo: "火的元素只取其一，不取其重" },
      { icon: "Scale", label: "求平衡", memo: "某宮元素過盛，便減其有餘" },
    ],
  },
  "fangwei-shanshui": {
    form: "grid9",
    items: [
      { icon: "BookOpen", pos: "東南", label: "文昌位", memo: "傳統上認為有利於學業與學習" },
      { icon: "Sprout", pos: "西南", label: "坤地", memo: "不取其高峻，取其厚重" },
      { icon: "Handshake", pos: "東", label: "貴人山", memo: "在宅之東是貴人" },
      { icon: "TriangleAlert", pos: "西", label: "小人山", memo: "在宅之西成小人" },
      { icon: "Mountain", pos: "北", label: "玄武靠山", memo: "北方有山，稱為有靠" },
    ],
  },
  "woshi-tiaozheng": {
    form: "set",
    items: [
      { icon: "MirrorRound", label: "鏡子", memo: "鏡子蓋一蓋" },
      { icon: "Sword", label: "刀劍虎圖", memo: "圖劍收一收" },
      { icon: "Blinds", label: "落地窗", memo: "以窗簾、綠植或遮陽收一收" },
      { icon: "Toilet", label: "廁所", memo: "夠用即可，不宜喧賓奪主" },
      { icon: "BedDouble", label: "臥室", memo: "皇帝的臥室卻非常小，牀更小", book: true },
    ],
  },
  "cesuo-xuanwei": {
    form: "grid9",
    items: [
      { icon: "User", pos: "南", label: "避離九", memo: "把污濁之處安在『頭』上" },
      { icon: "Toilet", pos: "西", label: "選兌七", memo: "優選是兌七位與艮八位" },
      { icon: "CircleCheck", pos: "東北", label: "選艮八", memo: "避九避六，選七與八" },
      { icon: "Vault", pos: "西北", label: "避乾六", memo: "傳統亦視之為家中的財庫" },
    ],
  },
  "zhao-xiaoren": {
    form: "steps",
    items: [
      { icon: "ShieldCheck", label: "養正氣", memo: "正氣足，外邪不侵", book: true },
      { icon: "Flower2", label: "撤假花", memo: "只有花的相，沒有花的氣", book: true },
      { icon: "Amphora", label: "收空瓶", memo: "花瓶不可就這樣空著放在家中" },
      { icon: "Sofa", label: "多留白", memo: "寬敞明亮，物品稀少，這叫留白" },
    ],
  },
  "guangsha-xingsha": {
    form: "versus",
    items: [
      { icon: "Sun", label: "光煞", memo: "反光的物體，最容易形成光煞" },
      { icon: "Sword", label: "形煞", memo: "以尖銳、壓迫的形態指向人" },
      { icon: "Blinds", label: "化光煞", memo: "移走鏡、遮住面、改變光路" },
      { icon: "Shield", label: "化形煞", memo: "形煞攻防不出四路：攻、反、守、避" },
    ],
  },
  "caiwu-tongdao": {
    form: "steps",
    items: [
      { mark: "☷", el: "土", label: "坤二財源", memo: "財物如礦藏埋在坤土之中" },
      { mark: "☱", el: "金", label: "兌七通道", memo: "財物由源入庫必經的通道" },
      { mark: "☰", label: "乾六財庫", memo: "收入最終要落入此處，才算真正落袋" },
    ],
  },
  "bazhai-baxing": {
    form: "grid9",
    items: [
      { mark: "☴", el: "土", pos: "東南", label: "禍害祿存", memo: "下一爻變乃祿存" },
      { mark: "☲", el: "金", pos: "南", label: "絕命破軍", memo: "中爻獨變系破軍" },
      { mark: "☷", el: "金", pos: "西南", label: "延年", memo: "三爻俱變延年金" },
      { mark: "☳", el: "火", pos: "東", label: "五鬼", memo: "上二爻變成五鬼" },
      { icon: "DoorOpen", pos: "中", label: "乾門盤", memo: "以乾門為例走一遍" },
      { mark: "☱", el: "木", pos: "西", label: "生氣", memo: "上一爻變為生氣" },
      { mark: "☶", el: "土", pos: "東北", label: "天醫巨門", memo: "下二爻變作巨門" },
      { mark: "☵", el: "水", pos: "北", label: "六煞", memo: "上下爻變六煞水" },
      { mark: "☰", el: "木", pos: "西北", label: "伏位", memo: "三爻不動本伏位" },
    ],
  },
  "yangzhai-jinji": {
    form: "set",
    items: [
      { icon: "CookingPot", label: "門主灶", memo: "家中三才門主竈" },
      { icon: "Route", label: "路要環抱", memo: "門前路成半月形環抱住宅" },
      { icon: "Waves", label: "院中忌水", memo: "水佔中宮，格局先已失衡" },
      { icon: "Square", label: "戶型方正", memo: "住宅平面忌凹凸不方正" },
      { icon: "Frame", label: "牆要留白", memo: "室內壁畫忌懸掛過多" },
    ],
  },
  "liunian-jiugong": {
    form: "grid9",
    items: [
      { mark: "☴", pos: "東南", label: "第3站 巽", memo: "巽宮十九至二十七歲" },
      { mark: "☲", pos: "南", label: "第4站 離", memo: "離宮二十八至三十六歲" },
      { mark: "☷", pos: "西南", label: "第5站 坤", memo: "坤宮三十七至四十五歲" },
      { mark: "☳", pos: "東", label: "第2站 震", memo: "震宮十至十八歲" },
      { icon: "RefreshCw", pos: "中", label: "再走一圈", memo: "七十三歲之後再回艮宮" },
      { mark: "☱", pos: "西", label: "第6站 兌", memo: "兌宮四十六至五十四歲" },
      { mark: "☶", pos: "東北", label: "第1站 艮", memo: "艮宮主一至九歲" },
      { mark: "☵", pos: "北", label: "第8站 坎", memo: "坎宮六十四至七十二歲" },
      { mark: "☰", pos: "西北", label: "第7站 乾", memo: "乾宮五十五至六十三歲" },
    ],
  },
  "guahua-guazhong": {
    form: "steps",
    items: [
      { icon: "Clock", label: "分動靜", memo: "鐘有指針日夜走動" },
      { icon: "Mountain", label: "配五行", memo: "山主高，色主青綠，五行屬木" },
      { icon: "Circle", label: "看形狀", memo: "圓形鐘的象意屬金" },
      { icon: "Brain", label: "想象意", memo: "象徵腦子晝夜不停地轉" },
      { icon: "Bed", label: "看住的人", memo: "對好睡的人與失眠的人，結論可以不同" },
    ],
  },
  "xiangfa-zonglun": {
    form: "steps",
    items: [
      { icon: "ScanFace", label: "看面", memo: "先以面相定大方向", book: true },
      { icon: "AudioLines", label: "聽聲", memo: "再以聲相驗證", book: true },
      { icon: "Footprints", label: "觀行", memo: "再以行相覆核", book: true },
      { icon: "CheckCheck", label: "合參", memo: "三者同向，判斷纔站得住" },
    ],
  },
  "wuxing-ren": {
    form: "set",
    items: [
      { icon: "TreePine", el: "木", label: "木型直", memo: "身形瘦長，骨架修長" },
      { icon: "Flame", el: "火", label: "火型尖", memo: "上尖下闊名為火" },
      { icon: "Mountain", el: "土", label: "土型厚", memo: "土形敦厚背如龜" },
      { icon: "Box", el: "金", label: "金型方", memo: "方方正正，骨肉結實" },
      { icon: "Droplets", el: "水", label: "水型潤", memo: "珠圓玉潤，膚質柔潤" },
    ],
  },
  "meixiang": {
    form: "set",
    items: [
      { icon: "Feather", label: "清眉", memo: "根根分明、不雜亂" },
      { icon: "Paintbrush", label: "濁眉", memo: "濃黑成團、界限不清" },
      { icon: "Wind", label: "順眉", memo: "毛髮順勢而生" },
      { icon: "ArrowUp", label: "逆眉", memo: "毛髮倒生豎立" },
      { icon: "Pin", label: "懸針紋", memo: "它是長期蹙眉留下的痕跡" },
    ],
  },
  "etou-shangting": {
    form: "stack",
    items: [
      { icon: "Sunrise", label: "髮際至眉", memo: "上庭主早年與長輩" },
      { icon: "Sun", label: "眉至鼻尖", memo: "中庭主中年與自身" },
      { icon: "Sunset", label: "鼻尖至下巴", memo: "下庭主晚年與後代" },
    ],
  },
  "erxiang": {
    form: "steps",
    items: [
      { icon: "Ear", el: "水", label: "明開竅", memo: "腎開竅於耳" },
      { icon: "Maximize2", label: "看大小", memo: "耳之大小談根基與膽識" },
      { icon: "Droplet", el: "水", label: "看耳垂", memo: "耳垂便是這滴水的墜處" },
      { icon: "Hourglass", label: "計年齡", memo: "耳朵是五官之中唯一終身生長的一個", book: true },
    ],
  },
  "bixiang": {
    form: "steps",
    items: [
      { icon: "Wind", el: "金", label: "鼻主氣", memo: "鼻是呼吸的門戶" },
      { icon: "Route", label: "論曲直", memo: "直則衝，曲則順" },
      { icon: "DoorOpen", label: "朝天鼻", memo: "這種鼻形沒有遮擋，風可以長驅直入" },
      { icon: "Coins", label: "得推論", memo: "不說破財，而說留不住錢", book: true },
    ],
  },
  "xiaba": {
    form: "versus",
    items: [
      { icon: "Circle", label: "飽滿", memo: "飽滿為佳", book: true },
      { icon: "Triangle", label: "尖窄", memo: "尖窄不利", book: true },
      { icon: "Zap", label: "短下巴", memo: "敏銳與神經質，本是一體兩面" },
      { icon: "Ship", label: "長而前凸", memo: "如同船頭破浪，主進取" },
    ],
  },
  "shouxiang-rumen": {
    form: "versus",
    items: [
      { icon: "ThumbsUp", label: "拇指直", memo: "立場堅定、不易妥協" },
      { icon: "Undo2", label: "拇指彎", memo: "能屈能伸、隨境調整" },
      { icon: "Bone", label: "骨為陽", memo: "硬者為陽，骨為陽" },
      { icon: "Hand", label: "肉為陰", memo: "軟者為陰，肉為陰" },
    ],
  },
  "shouzhi-changduan": {
    form: "set",
    items: [
      { icon: "BookOpen", label: "食指較長", memo: "語言與記憶能力相對較強" },
      { icon: "PersonStanding", label: "無名指較長", memo: "肢體協調性高，動作學習快" },
      { icon: "Equal", label: "兩指等長", memo: "為人正直、誠實" },
    ],
  },
  "jiugong-mianxiang": {
    form: "grid9",
    items: [
      { mark: "☲", el: "火", pos: "南", label: "額頭", memo: "額頭為離九宮，居最上" },
      { mark: "☳", el: "木", pos: "東", label: "左頰", memo: "其左頰為震三" },
      { mark: "中", el: "土", pos: "中", label: "鼻子", memo: "鼻子為中宮，居臉之正中" },
      { mark: "☱", el: "金", pos: "西", label: "右頰", memo: "右頰為兌七" },
      { mark: "☵", el: "水", pos: "北", label: "下巴", memo: "下巴為坎一宮，居最下" },
    ],
  },
  "gongde-wen": {
    form: "versus",
    items: [
      { icon: "HandHeart", label: "暗處行善", memo: "善事做在暗處" },
      { icon: "Eye", label: "眼下小紋", memo: "紋路顯在眼下" },
      { icon: "Heart", label: "心感應", memo: "這一念，是心的感應", book: true },
      { icon: "Brain", label: "腦推理", memo: "分析、推敲、說服自己，才是大腦的推理", book: true },
    ],
  },
  "xingming-rumen": {
    form: "steps",
    items: [
      { icon: "Compass", label: "大義", memo: "名字，首先是大義", book: true },
      { icon: "BookOpen", label: "字意", memo: "避開字意消極的字" },
      { mark: "忍", label: "字形", memo: "拆開來看，是心上懸著一把刀", book: true },
      { icon: "PenLine", label: "筆畫", memo: "順便兼顧就好，不作主要依據", book: true },
    ],
  },
  "qiming-jinji": {
    form: "set",
    items: [
      { icon: "Sun", label: "過陽", memo: "氣勢過大的字，傳統認為常人難以承載" },
      { icon: "Moon", label: "過陰", memo: "『影』、『夢』主虛幻" },
      { icon: "ArrowUpDown", label: "顛倒", memo: "名字用字與性別倒置" },
      { icon: "Volume2", label: "發音", memo: "一開一合相配，才是平衡" },
      { icon: "LayoutGrid", label: "字形", memo: "各字結構也不宜全數相同" },
      { icon: "Ear", label: "諧音", memo: "『吳立』近『無力』" },
    ],
  },
  "zixing-wuxing": {
    form: "set",
    items: [
      { mark: "丶", el: "水", label: "點為水", memo: "點如水滴" },
      { mark: "丨", el: "木", label: "豎為木", memo: "豎如樹幹向上生發" },
      { mark: "一", el: "土", label: "橫為土", memo: "橫如土地平鋪" },
      { mark: "丿", el: "火", label: "撇為火", memo: "撇如火焰外揚" },
      { mark: "亅", el: "金", label: "鉤為金", memo: "鉤捺如金屬收鋒" },
    ],
  },
  "fayin-wuxing": {
    form: "stack",
    items: [
      { mark: "bp", el: "土", label: "脣音屬土", memo: "脣音靠脣" },
      { mark: "zs", el: "金", label: "齒音屬金", memo: "齒音是氣流摩擦前齒之音" },
      { mark: "dt", el: "火", label: "舌音屬火", memo: "舌音靠舌尖" },
      { mark: "jq", el: "木", label: "牙音屬木", memo: "牙音是舌根筋力上衝、氣過後槽牙之音" },
      { mark: "gk", el: "水", label: "喉音屬水", memo: "喉音靠軟顎與喉嚨" },
    ],
  },
  "xuanming-shiwu": {
    form: "steps",
    items: [
      { icon: "Scale", label: "喜用神", memo: "不是數缺,而是先定喜用神" },
      { icon: "BookOpen", label: "字義", memo: "先看字義是否吉祥、是否合用" },
      { icon: "Puzzle", label: "部首字形", memo: "再看部首與字形是否助益" },
      { icon: "Calculator", label: "數理", memo: "繼而參照數理" },
      { icon: "Volume2", label: "音律", memo: "檢查唸起來是否順口平衡" },
    ],
  },
  "shouji-baxing": {
    form: "steps",
    items: [
      { icon: "Link", label: "逐對配星", memo: "逐對相鄰數字配星" },
      { icon: "ChartColumn", label: "統計", memo: "何星最多、何星全缺" },
      { icon: "Smartphone", label: "看尾號", memo: "手機號最強的磁場位置是尾號", book: true },
      { icon: "Scale", label: "看兩面", memo: "每顆星都有兩面" },
      { icon: "Heart", label: "勿急換號", memo: "先修自己的正念", book: true },
    ],
  },
  "touxiang-rumen": {
    form: "steps",
    items: [
      { icon: "Circle", label: "太極", memo: "太極是整體的第一印象" },
      { icon: "SunMoon", label: "陰陽", memo: "陰陽層次如幼兒的簡筆畫", book: true },
      { icon: "Grid2x2", label: "四象", memo: "四象層次如添了眉毛鼻子的圖畫", book: true },
      { mark: "☰", label: "五行八卦", memo: "八卦層次則如寫實畫像，纖毫畢現", book: true },
    ],
  },
  "katong-touxiang": {
    form: "stack",
    items: [
      { icon: "Brain", label: "頭", memo: "頭過大者，謂思慮過盛" },
      { mark: "眉", label: "眉", memo: "長、清、彎、黑、亮為優" },
      { icon: "Coins", label: "鼻", memo: "以鼻為財務的通道" },
      { icon: "PersonStanding", label: "身", memo: "頭大而頸細，是體靜而神不靜" },
    ],
  },
  "wuxing-chuanyi": {
    form: "ring",
    items: [
      { icon: "TreePine", el: "木", label: "寅卯木日", memo: "兩天紅，一個白", book: true },
      { icon: "Flame", el: "火", label: "巳午火日", memo: "兩天黃，一個白", book: true },
      { icon: "Mountain", el: "土", label: "土日", memo: "土日恆為白色，夾在每兩日之間" },
      { icon: "Coins", el: "金", label: "申酉金日", memo: "兩天黑，一個白", book: true },
      { icon: "Droplets", el: "水", label: "亥子水日", memo: "兩天綠，一個白", book: true },
    ],
  },
  "gaiyun-zonggang": {
    form: "ring",
    items: [
      { icon: "TreePine", el: "木", label: "命宮屬木", memo: "水生木，吉方向北" },
      { icon: "Flame", el: "火", label: "命宮屬火", memo: "木生火，吉方為正東或東南" },
      { icon: "Mountain", el: "土", label: "命宮屬土", memo: "火生土，吉方向南" },
      { icon: "Coins", el: "金", label: "命宮屬金", memo: "土生金，吉方首選東北，次選西南" },
      { icon: "Droplets", el: "水", label: "命宮屬水", memo: "金生水，吉方為正西或西北" },
    ],
  },
  "woshou-ceyun": {
    form: "versus",
    items: [
      { icon: "Sun", label: "陽", memo: "溫暖、向上、積極、流暢、富足", book: true },
      { icon: "Snowflake", label: "陰", memo: "寒冷、向下、消極、坎坷", book: true },
      { icon: "Handshake", label: "第一握", memo: "見面時握一次", book: true },
      { icon: "DoorOpen", label: "第二握", memo: "談完離開時再握一次", book: true },
    ],
  },
  "xueshu-xiude": {
    form: "stack",
    items: [
      { icon: "Orbit", label: "道", memo: "道是宇宙的核心", book: true },
      { icon: "HeartHandshake", label: "德", memo: "德則是道的外顯", book: true },
      { icon: "Map", label: "術", memo: "有了地圖，仍須自己起步去走", book: true },
    ],
  },
  "zhuyili": {
    form: "versus",
    items: [
      { icon: "PersonStanding", label: "自己", memo: "放在自己身上，會感覺充滿力量", book: true },
      { icon: "Smartphone", label: "短片", memo: "放在無聊的短片上，會感覺空虛疲憊", book: true },
      { icon: "TreePine", label: "實物", memo: "放在實實在在的物體上，會感覺真切踏實", book: true },
      { icon: "Cloud", label: "空想", memo: "放在虛無縹緲的想法上，則會感覺如陷夢魘", book: true },
    ],
  },
  "xiuxing-benzhi": {
    form: "versus",
    items: [
      { icon: "Flower2", label: "形式", memo: "不看儀式做了多少" },
      { icon: "Footprints", label: "行為", memo: "只看行為改了多少" },
      { icon: "Sofa", label: "安逸", memo: "安逸未必快樂" },
      { icon: "Mountain", label: "克服困難", memo: "把困難看作成長的階梯" },
    ],
  },
  "nianjing-yuanli": {
    form: "stack",
    items: [
      { mark: "唵", label: "頭", memo: "唵音作用於頭", book: true },
      { mark: "阿", label: "口", memo: "阿音作用於口", book: true },
      { mark: "吽", label: "心", memo: "吽音作用於心", book: true },
      { icon: "House", label: "根本", memo: "發心與生活,才是根本" },
    ],
  },
  "guanghuan-toushe": {
    form: "versus",
    items: [
      { icon: "Sun", label: "光環效應", memo: "由人的一點,斷定人的全部" },
      { icon: "Projector", label: "投射效應", memo: "由自己的內心,斷定他人的內心" },
      { icon: "Shirt", label: "衣著光鮮", memo: "著裝與能力,本是兩回事" },
      { icon: "Snowflake", label: "自己覺得冷", memo: "便想方設法要給孩子多穿一條秋褲" },
    ],
  },
  "sunshi-yanwu": {
    form: "versus",
    items: [
      { icon: "Smile", label: "得一百", memo: "得到一百塊錢,可能只高興一會兒", book: true },
      { icon: "Frown", label: "失一百", memo: "丟了一百塊錢,卻會記掛很久", book: true },
      { icon: "TrendingDown", label: "不甘心", memo: "沉沒的成本越大,越不甘心停手" },
      { icon: "Hand", label: "先設界", memo: "先定下額度與停手條件" },
    ],
  },
  "bulisi": {
    form: "versus",
    items: [
      { icon: "Trophy", label: "想結果", memo: "站在領獎台上、拿到想要的東西" },
      { icon: "Footprints", label: "演過程", memo: "投籃時用多大的速度、多大的力度" },
      { icon: "Cloud", label: "只想不做", memo: "只剩下想像，效應便無從落地" },
      { icon: "Dumbbell", label: "配合實練", memo: "演練要與實練配合" },
    ],
  },
  "abcde": {
    form: "steps",
    items: [
      { mark: "A", label: "事件", memo: "同一間課室、同一片吵鬧聲" },
      { mark: "B", label: "信念", memo: "各自對吵鬧的解讀" },
      { mark: "C", label: "後果", memo: "一個惶恐，一個歡喜" },
      { mark: "D", label: "質疑", memo: "像辯論一樣，與原有信念正面交鋒" },
      { mark: "E", label: "新效果", memo: "惶恐變成了歡喜" },
    ],
  },
  "feiman": {
    form: "ring",
    items: [
      { icon: "NotebookPen", label: "選概念", memo: "拿一張紙寫下自己對這個概念的理解" },
      { icon: "Baby", label: "試講", memo: "假裝面前坐著一個沒有基礎的小孩子" },
      { icon: "Puzzle", label: "補缺口", memo: "專挑卡殼之處重讀、重想" },
      { icon: "Presentation", label: "簡化傳授", memo: "把概念真正講給一個人聽" },
    ],
  },
  "kuazhang-jiena": {
    form: "steps",
    items: [
      { icon: "Eye", label: "覺察", memo: "不批判，只辨認" },
      { icon: "Megaphone", label: "誇張接納", memo: "受了受了，一受就了，不受不了", book: true },
      { icon: "Gauge", label: "再感受", memo: "也許還剩一點懶，但強度已不如前" },
      { icon: "Leaf", label: "回歸寧靜", memo: "只剩下一個安靜的自己" },
    ],
  },
  "renxin-fengshui": {
    form: "versus",
    items: [
      { mark: "陰", label: "聚陰", memo: "抱怨人、嫉妒人、算計人、憎恨人", book: true },
      { mark: "陽", label: "聚陽", memo: "樂善好施、樂於助人、想人好處", book: true },
      { icon: "CloudLightning", label: "疑心", memo: "勿讓對風水的擔憂,本身成為最壞的風水" },
      { icon: "Anchor", label: "心安", memo: "心安,則細節之得失,皆屬次要" },
    ],
  },
  "yeli-neiyin": {
    form: "versus",
    items: [
      { icon: "Bean", label: "內因", memo: "業力是種子" },
      { icon: "CloudSun", label: "外因", memo: "風水是環境" },
      { icon: "Heart", label: "內修", memo: "待人謙和、行事利他、順境不驕、逆境不怨" },
      { icon: "House", label: "外修", memo: "整理居所與工作環境" },
    ],
  },
  "zhuanqian-fengshui": {
    form: "versus",
    items: [
      { icon: "Clock", label: "時間限制", memo: "一天至多二十四小時" },
      { icon: "Copy", label: "複製模式", memo: "模式替他同時在多個地點運作" },
      { icon: "MapPin", label: "空間限制", memo: "對象人數便被地理範圍鎖死" },
      { icon: "Globe", label: "善用工具", memo: "網上商店不受一城一地的限制", book: true },
    ],
  },
  "shipo-pianshu": {
    form: "set",
    items: [
      { icon: "Siren", label: "先震懾", memo: "以責備與恐嚇交替的手法使人自責、恐懼" },
      { icon: "Shuffle", label: "前後矛盾", memo: "被指出矛盾時不解釋" },
      { icon: "BookOpen", label: "夾帶私貨", memo: "滿口大道理,卻在道理中夾帶私貨" },
      { icon: "Users", label: "團體造勢", memo: "營造眾人皆因他受益的氣氛" },
      { icon: "Hourglass", label: "藉口搪塞", memo: "以時機未到、上面不讓說之類理由搪塞過去" },
    ],
  },
  "xiangshu-yuanli": {
    form: "versus",
    items: [
      { mark: "數", label: "先天", memo: "取數用先天八卦" },
      { mark: "象", label: "後天", memo: "取象用後天八卦" },
      { mark: "損", label: "有餘", memo: "哪一面過盛便抑之", book: true },
      { mark: "補", label: "不足", memo: "哪一面不足便扶之", book: true },
    ],
  },
  "xingqing-liaofa": {
    form: "steps",
    items: [
      { icon: "Wind", label: "情緒生", memo: "情緒一生,氣血隨之或暢或滯", book: true },
      { icon: "HeartPulse", label: "五情配五臟", memo: "怨傷脾、恨傷心、惱傷肺、怒傷肝、煩傷腎", book: true },
      { icon: "Scale", label: "回中和", memo: "調養的方向便是使之回到中和" },
      { icon: "Sprout", label: "修自己", memo: "不怨他人,只修自己", book: true },
    ],
  },
  "yangsheng-gongfa": {
    form: "set",
    items: [
      { icon: "Sun", label: "採日光", memo: "這門功法的極致簡化版,就是曬太陽", book: true },
      { icon: "PersonStanding", label: "昇陽跳", memo: "如孩童跳躍行走" },
      { icon: "Trees", label: "五行五浴", memo: "把戶外、陽光、流水與土地,重新納入日常生活" },
      { icon: "Scale", label: "守分寸", memo: "日光不久曬、活動不逞強" },
    ],
  },
};
