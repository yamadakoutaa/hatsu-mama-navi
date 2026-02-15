/* ========================================
   はつママナビ - アプリロジック
   廿日市市 妊娠・出産サポートナビ
   ======================================== */

// ========== グローバル状態 ==========
let currentTimeline = [];
let currentFormData = null;
let activeStatusFilter = 'all';
let activeCategoryFilter = 'all';
let activeAssigneeFilter = 'all'; // 'all', 'mama', 'papa', 'both', 'unassigned'
let chatMessages = [];
let chatContext = null; // タイムラインカードから開いた時のコンテキスト

// ========== ステップ管理 ==========
function nextStep(step) {
  if (step === 2) {
    const dueDate = document.getElementById('dueDate').value;
    if (!dueDate) {
      alert('出産予定日を入力してください');
      return;
    }
  }
  goToStep(step);
}

function prevStep(step) {
  goToStep(step);
}

function goToStep(step) {
  document.querySelectorAll('.form-step').forEach(el => el.classList.remove('active'));
  document.querySelector(`.form-step[data-step="${step}"]`).classList.add('active');

  document.querySelectorAll('.progress-step').forEach(el => {
    const s = parseInt(el.dataset.step);
    el.classList.remove('active', 'completed');
    if (s === step) el.classList.add('active');
    if (s < step) el.classList.add('completed');
  });

  document.querySelectorAll('.progress-line').forEach(el => {
    const l = parseInt(el.dataset.line);
    el.classList.remove('active', 'completed');
    if (l < step) el.classList.add('completed');
    if (l === step) el.classList.add('active');
  });

  document.getElementById('formHero').scrollIntoView({ behavior: 'smooth' });
}

// ========== フォームデータ取得 ==========
function getFormData() {
  const dueDate = new Date(document.getElementById('dueDate').value);
  const pregnancyStatus = document.querySelector('input[name="pregnancyStatus"]:checked').value;
  const mamaWork = document.querySelector('input[name="mamaWork"]:checked').value;
  const papaWork = document.querySelector('input[name="papaWork"]:checked').value;
  const insurance = document.querySelector('input[name="insurance"]:checked').value;
  const birthPlace = document.querySelector('input[name="birthPlace"]:checked').value;
  const childNum = parseInt(document.querySelector('input[name="childNum"]:checked').value);
  const income = document.getElementById('income').value;
  return { dueDate, pregnancyStatus, mamaWork, papaWork, insurance, birthPlace, childNum, income };
}

// ========== 日付ユーティリティ ==========
function formatDate(date) {
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
}

function formatDateShort(date) {
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

function addDays(date, days) {
  const r = new Date(date);
  r.setDate(r.getDate() + days);
  return r;
}

function addMonths(date, months) {
  const r = new Date(date);
  r.setMonth(r.getMonth() + months);
  return r;
}

// ========== 補助金計算 ==========
function calculateBenefits(data) {
  const benefits = [];

  benefits.push({
    name: '出産育児一時金', amount: 500000, icon: '&#x1F3E5;',
    description: '健康保険から支給される出産費用の助成',
    timing: '出産時（直接支払制度で病院が手続き）'
  });

  benefits.push({
    name: '出産応援給付金', amount: 50000, icon: '&#x1F381;',
    description: '廿日市市の妊娠・子育て応援金（妊娠届出時）',
    timing: '妊娠届出・保健師面談後（振込まで4〜5ヶ月）'
  });

  benefits.push({
    name: '子育て応援給付金', amount: 50000, icon: '&#x1F381;',
    description: '廿日市市の妊娠・子育て応援金（出生届出後）',
    timing: '産後2ヶ月頃の保健師訪問・面談後'
  });

  let jidouMonthly = data.childNum >= 3 ? 30000 : 15000;
  benefits.push({
    name: '児童手当（年額）', amount: jidouMonthly * 12, icon: '&#x1F4B4;',
    description: `0〜3歳未満：月額${jidouMonthly.toLocaleString()}円`,
    timing: '出生届提出後15日以内に申請'
  });

  if (data.mamaWork === 'employed' && data.insurance === 'shakai') {
    benefits.push({
      name: '出産手当金', amount: null, icon: '&#x1F4BC;',
      description: '産前42日・産後56日分の給与の約2/3が支給',
      timing: '産休期間中（勤務先の健保に申請）', variable: true
    });
  }

  if (data.mamaWork === 'employed' || data.mamaWork === 'parttime') {
    benefits.push({
      name: '育児休業給付金', amount: null, icon: '&#x1F3E0;',
      description: '育休中の給与の67%（半年後は50%）が支給',
      timing: '育児休業開始後（ハローワーク経由で申請）', variable: true
    });
  }

  benefits.push({
    name: '妊婦健診費助成', amount: null, icon: '&#x1FA7A;',
    description: '14回分の妊婦健診費を補助券で助成',
    timing: '母子手帳交付時に補助券セットを受け取り', variable: true
  });

  benefits.push({
    name: 'こども医療費助成', amount: null, icon: '&#x1F489;',
    description: '高校3年生まで医療費の自己負担を助成',
    timing: '出生後に申請（お子さんの健康保険証が必要）', variable: true
  });

  return benefits;
}

// ========== タイムライン生成（行政 + 生活タスク統合） ==========
function generateTimeline(data) {
  const dueDate = data.dueDate;
  const timeline = [];
  let idCounter = 0;

  function pushItem(item) {
    item.id = `tl-${idCounter++}`;
    item.done = false;
    item.assignee = ''; // 'mama', 'papa', or ''
    timeline.push(item);
  }

  // ---------- 行政手続き (action / money / health) ----------
  const ninpuTodoke = addDays(dueDate, -240);

  pushItem({
    date: ninpuTodoke, label: '妊娠初期', title: '妊娠届出・母子手帳の受け取り',
    description: '廿日市市の各ネウボラ窓口で妊娠届を提出し、母子手帳と妊婦健診補助券セットを受け取ります。保健師との面談もこの時に行います。',
    guide: '【次のステップ】\n① 医療機関で妊娠の確定診断を受ける\n② 以下のネウボラ窓口のいずれかに行く\n・ネウボラはつかいち（あいプラザ内）☎ 0829-30-9188\n・ネウボラおおの（大野支所）☎ 0829-30-3309\n・ネウボラさいき（佐伯支所）☎ 0829-72-1124\n・ネウボラよしわ（吉和支所）☎ 0829-77-2113\n・ネウボラみやじま（宮島支所）☎ 0829-44-2001\n③ 妊娠届を記入・提出\n④ 保健師と面談（30分程度）\n⑤ 母子手帳・補助券セットを受け取る\n【持ち物】マイナンバーカードまたは通知カード、本人確認書類（運転免許証等）、医療機関の診察券',
    type: 'action', category: 'official', where: 'あいプラザ（子育て応援室）', money: null
  });

  pushItem({
    date: ninpuTodoke, label: '妊娠初期', title: '出産応援給付金の申請',
    description: '妊娠届出時の保健師面談後にアンケートに回答し、申請書を提出。約4〜5ヶ月後に5万円が振り込まれます。',
    guide: '【次のステップ】\n① 妊娠届出時の保健師面談を受ける（上の項目と同時）\n② アンケートに回答する\n③ 出産応援給付金の申請書を記入・提出\n④ 約4〜5ヶ月後に指定口座に5万円が振り込まれる\n【持ち物】振込先の銀行口座情報（通帳またはキャッシュカード）\n【問い合わせ】子育て応援室 ☎ 0829-30-9188',
    type: 'money', category: 'official', where: 'あいプラザ（子育て応援室）', money: '50,000円'
  });

  pushItem({
    date: addDays(dueDate, -230), label: '妊娠中', title: '妊婦健診の開始（全14回）',
    description: '補助券を使って定期的に妊婦健診を受診します。' + (data.birthPlace === 'satogaeri' ? '里帰り先（県外）での受診分は後日償還払いとなります。' : '広島県内の産科医療機関で補助券が使えます。'),
    guide: '【次のステップ】\n① 母子手帳と一緒にもらった補助券セット（14回分）を確認\n② かかりつけの産科医療機関を決める\n③ 健診のたびに補助券を1枚ずつ提出\n【健診スケジュールの目安】\n・〜23週：4週間に1回\n・24〜35週：2週間に1回\n・36週〜出産：1週間に1回\n【持ち物】母子手帳、補助券、健康保険証、診察券' + (data.birthPlace === 'satogaeri' ? '\n【里帰り出産の方】県外の医療機関では補助券が使えないため、一旦全額自費で支払い、後日ネウボラ窓口で領収書・明細書を提出して償還払いを受けます。' : ''),
    type: 'health', category: 'official', where: '産科医療機関', money: null
  });

  pushItem({
    date: addDays(dueDate, -150), label: '安定期', title: '妊婦歯科健診（無料）',
    description: '安定期に入ったら「妊婦歯科健康診査補助券」を使って歯科健診を受けましょう。歯科健診の費用が助成されます（治療費は対象外）。',
    guide: '【次のステップ】\n① 母子手帳交付時にもらった「妊婦歯科健康診査補助券」を確認\n② 廿日市市の指定歯科医療機関に電話で予約（「妊婦歯科健診希望」と伝える）\n③ 予約日に受診（安定期の16〜27週頃がおすすめ）\n【持ち物】妊婦歯科健康診査補助券、母子手帳、健康保険証\n【注意】健診費用は無料ですが、虫歯が見つかった場合の治療費は通常の保険診療です。妊娠中でも安定期なら多くの治療が可能です。',
    type: 'health', category: 'official', where: '指定歯科医療機関', money: null
  });

  pushItem({
    date: addDays(dueDate, -90), label: '出産3ヶ月前頃', title: '出産育児一時金の確認',
    description: '出産する病院で「直接支払制度」が使えるか確認しましょう。使える場合は病院で合意文書に署名するだけでOK。出産費用から50万円が差し引かれます。',
    guide: '【次のステップ】\n① 出産予定の病院の受付で「直接支払制度を利用したい」と伝える\n② 病院から「直接支払制度合意文書」を受け取り、署名する\n③ 出産時に自動的に50万円が病院に直接支払われる\n④ 出産費用が50万円未満の場合は、差額を健康保険に請求できる\n【直接支払制度が使えない場合】\n・病院に「受取代理制度」があるか確認\n・どちらもない場合は出産費用を一旦全額立て替え、後日加入している健康保険に請求\n【問い合わせ】加入している健康保険組合、または勤務先の総務部',
    type: 'money', category: 'official', where: '出産予定の病院', money: '500,000円'
  });

  if (data.mamaWork === 'employed') {
    const sanzenStart = addDays(dueDate, -42);
    pushItem({
      date: sanzenStart, label: formatDateShort(sanzenStart) + '頃', title: '産前休暇の開始',
      description: '出産予定日の6週間前から産前休暇を取得できます。出産手当金の申請書を会社に提出しましょう。',
      guide: '【次のステップ】\n① 産前休暇の開始日を確認（出産予定日の42日前から取得可能）\n② 勤務先の総務・人事部に産休開始日を連絡\n③ 「出産手当金支給申請書」を会社からもらう\n④ 業務の引き継ぎを完了させる\n⑤ 産休に入ったら出産手当金の申請書の「本人記入欄」を記入\n【出産手当金について】産前42日＋産後56日の計98日分の給与の約2/3が支給されます\n【問い合わせ】勤務先の総務・人事部、または加入している健康保険組合',
      type: 'action', category: 'official', where: '勤務先', money: null
    });
  }

  pushItem({
    date: dueDate, label: formatDateShort(dueDate), title: '出産予定日',
    description: 'おめでとうございます！出産後は入院中に病院から出生届の用紙がもらえます。',
    guide: '【出産当日〜入院中にやること】\n① 病院から「出生証明書」（出生届の右半分）を受け取る\n② 赤ちゃんの名前が決まったら出生届を記入\n③ パパ・家族に出産報告リストの連絡をお願いする\n④ 入院中に病院から退院時の説明を受ける\n【入院日数の目安】普通分娩：5〜6日、帝王切開：7〜10日',
    type: 'action', category: 'official', where: '病院', money: null, highlight: true
  });

  pushItem({
    date: addDays(dueDate, 7), label: '出産後14日以内', title: '出生届の提出',
    description: '赤ちゃんが生まれたら14日以内に出生届を提出します。病院でもらった出生証明書と一緒に届け出ましょう。',
    guide: '【次のステップ】\n① 出生届の左半分（届出人記入欄）を記入する\n② 以下の持ち物を持って市役所へ\n③ 市民課窓口で出生届を提出（児童手当・こども医療費も同時に手続き可能）\n【持ち物リスト】\n・出生届（右半分は病院が記入済み）\n・母子手帳\n・届出人の本人確認書類（運転免許証等）\n・届出人の印鑑（任意だが持参推奨）\n【届出窓口】\n・廿日市市役所 市民課 ☎ 0829-30-9134\n・佐伯支所 ☎ 0829-72-1114\n・大野支所 ☎ 0829-30-1004\n・吉和支所 ☎ 0829-77-2113\n・宮島支所 ☎ 0829-44-2001\n【注意】休日・夜間も提出可能（宿直窓口）ですが、児童手当等の手続きは翌開庁日に改めて必要です。',
    type: 'action', category: 'official', where: '廿日市市役所 市民課', money: null
  });

  pushItem({
    date: addDays(dueDate, 7), label: '出産後すぐ', title: '赤ちゃんの健康保険加入',
    description: data.insurance === 'shakai'
      ? 'パパまたはママの勤務先を通じて、赤ちゃんの健康保険の加入手続きをします。'
      : '廿日市市役所で国民健康保険に加入手続きをします。出生届と同時に手続きできます。',
    guide: data.insurance === 'shakai'
      ? '【次のステップ】\n① 収入が多い方の扶養に入れるのが一般的（勤務先に確認）\n② 勤務先の総務・人事部に「被扶養者異動届」を提出\n③ 赤ちゃんの健康保険証が届くまで1〜2週間程度\n【持ち物】赤ちゃんの出生証明書（コピー可）、届出人のマイナンバー\n【注意】保険証が届く前に病院を受診する場合は、一旦全額自費で支払い、後日保険証を持参して精算できます。'
      : '【次のステップ】\n① 出生届と同時に市役所の保険課で手続き可能\n② 国民健康保険への加入届を提出\n③ 赤ちゃんの保険証は即日〜数日で発行\n【持ち物】出生届の受理証明、世帯主の国民健康保険証、届出人のマイナンバーカード\n【届出窓口】廿日市市役所 保険課 ☎ 0829-30-9159',
    type: 'action', category: 'official', where: data.insurance === 'shakai' ? '勤務先' : '廿日市市役所 保険課', money: null
  });

  pushItem({
    date: addDays(dueDate, 10), label: '出産後15日以内', title: '児童手当の申請',
    description: `出産日の翌日から15日以内に申請しましょう。申請が遅れると、遅れた月分の手当が受けられません。0〜3歳は月額${data.childNum >= 3 ? '30,000' : '15,000'}円が支給されます。`,
    guide: `【次のステップ】\n① 出生届の提出と同日に手続きするのがベスト\n② 市役所こども課の窓口で「認定請求書」を記入・提出\n③ マイナポータルからの電子申請も可能\n【持ち物リスト】\n・請求者（生計中心者）の健康保険証\n・請求者名義の銀行口座（通帳またはキャッシュカード）\n・請求者のマイナンバーカードまたは通知カード\n・本人確認書類（運転免許証等）\n【届出窓口】廿日市市役所 こども課（児童係）☎ 0829-30-9153\n【注意】月末に生まれた場合、翌月15日以内に申請すれば出生月の翌月分から支給されます（15日特例）。`,
    type: 'money', category: 'official', where: '廿日市市役所 こども課', money: `月額${data.childNum >= 3 ? '30,000' : '15,000'}円`
  });

  pushItem({
    date: addDays(dueDate, 10), label: '保険証取得後', title: 'こども医療費助成の申請',
    description: '赤ちゃんの健康保険証ができたら申請します。受給者証をもらえば、18歳まで医療費の自己負担が助成されます。LINEでも申請可能です。',
    guide: '【次のステップ】\n① 赤ちゃんの健康保険証が届いたら手続き可能\n② 市役所こども課窓口で申請書を記入・提出\n③ 「福祉医療費受給者証」を受け取る\n④ 受診時に保険証と受給者証を窓口に提示\n【持ち物リスト】\n・赤ちゃんの健康保険証\n・保護者のマイナンバーカードまたは通知カード\n・保護者の本人確認書類\n【届出窓口】廿日市市役所 こども課 ☎ 0829-30-9153\n【LINEでも申請可能】廿日市市のLINE公式アカウントからも申請できます。',
    type: 'action', category: 'official', where: '廿日市市役所 こども課', money: null
  });

  const sango2 = addMonths(dueDate, 2);
  pushItem({
    date: sango2, label: '産後2ヶ月頃', title: '子育て応援給付金の申請',
    description: '産後2ヶ月頃に担当保健師が自宅に訪問し面談を行います。面談後にアンケートに回答し申請書を提出すると、約4〜5ヶ月後に5万円が振り込まれます。',
    guide: '【次のステップ】\n① 妊娠届出時に担当になった保健師から訪問日の連絡がある\n② 保健師が自宅に訪問（約30〜60分）\n③ 赤ちゃんの体重測定や健康チェック\n④ アンケートに回答・申請書を記入\n⑤ 約4〜5ヶ月後に5万円が振り込まれる\n【準備するもの】振込先の銀行口座情報\n【注意】訪問日の連絡がない場合は、子育て応援室（☎ 0829-30-9188）に連絡してください。',
    type: 'money', category: 'official', where: '自宅（保健師が訪問）', money: '50,000円'
  });

  if (data.birthPlace === 'satogaeri') {
    pushItem({
      date: sango2, label: '産後2ヶ月頃', title: '【里帰り中の方】子育て応援金の面談',
      description: '産後2ヶ月を過ぎても里帰り先にいる場合は、里帰り先の自治体の保健師との面談で申請できます。',
      guide: '【次のステップ】\n① 廿日市市の子育て応援室（☎ 0829-30-9188）に電話で相談\n② 里帰り先の自治体で面談を受ける方法を案内してもらう\n③ 里帰り先での面談後、申請手続きを行う\n【注意】廿日市市に戻ってからの面談も可能です。いずれにしても早めに子育て応援室に連絡しましょう。',
      type: 'action', category: 'official', where: '里帰り先の自治体', money: null
    });
  }

  pushItem({
    date: addMonths(dueDate, 1), label: '産後いつでも', title: '産前産後サポートセンターの利用',
    description: '骨盤ケア・べびぃケア・産後ヨガなどのプログラムを利用できます。育児の相談もできるので、気軽に訪問してみましょう。',
    guide: '【次のステップ】\n① 電話またはウェブで利用予約をする\n② 予約日にセンターを訪問\n【施設情報】\n・場所：学研廿日市市多世代サポートセンター1階（地御前エリア）\n・対象：妊娠中〜おおむね産後1年未満の方\n・スタッフ：保健師・助産師が常駐\n【利用できるプログラム】\n・骨盤ケア教室\n・べびぃケア（赤ちゃんの抱っこ・寝かせ方指導）\n・産後ヨガ\n・育児相談\n・ママ同士の交流\n【問い合わせ】子育て応援室 ☎ 0829-30-9188',
    type: 'health', category: 'official', where: '産前産後サポートセンター（地御前）', money: null
  });

  if (data.mamaWork === 'employed') {
    const sangoEnd = addDays(dueDate, 56);
    pushItem({
      date: sangoEnd, label: formatDateShort(sangoEnd) + '頃', title: '産後休暇の終了・育児休業の開始（出産する方）',
      description: '産後8週間の産後休暇が終了し、育児休業に入ります。育児休業給付金の申請は勤務先を通じてハローワークに行います。',
      guide: '【次のステップ】\n① 産後休暇終了前に勤務先に育児休業の開始を連絡\n② 勤務先を通じてハローワークに「育児休業給付金支給申請書」を提出\n③ 2ヶ月ごとに支給申請を行う（勤務先が代行する場合が多い）\n【育児休業給付金の金額】\n・開始から180日間：休業前の給与の67%\n・181日目以降：休業前の給与の50%\n【問い合わせ】勤務先の総務・人事部、またはハローワーク廿日市 ☎ 0829-32-8609',
      type: 'action', category: 'official', where: '勤務先・ハローワーク', money: null
    });
  }

  if (data.papaWork === 'employed' || data.papaWork === 'parttime') {
    pushItem({
      date: addDays(dueDate, 7), label: '出産後8週間以内', title: '産後パパ育休（出生時育児休業）の取得',
      description: 'パートナーも出生後8週間以内に最大4週間の育休を取得できます（2回に分割可能）。雇用保険加入者は「出生時育児休業給付金」の対象です。',
      guide: '【次のステップ】\n① 出産予定日の2週間前までに勤務先に申し出る\n② 「出生時育児休業申出書」を勤務先に提出\n③ 出生後8週間以内に最大4週間取得（2回に分割可能）\n④ 勤務先を通じてハローワークに給付金を申請\n\n【出生時育児休業給付金】\n・休業前の給与の67%が支給\n・雇用保険に加入していることが条件\n\n【通常の育児休業との違い】\n・産後パパ育休：出生後8週間以内に最大4週間（2回分割可）\n・通常の育児休業：1歳まで（延長あり）、2回に分割可\n・両方取得することも可能\n\n【問い合わせ】勤務先の総務・人事部',
      type: 'action', category: 'official', where: 'パートナーの勤務先', money: null
    });
  }

  if (data.birthPlace === 'satogaeri') {
    pushItem({
      date: addMonths(dueDate, 3), label: '里帰り後', title: '県外妊婦健診費の償還払い申請',
      description: '里帰り出産で県外の医療機関で妊婦健診を受けた場合、領収書・明細書を各ネウボラ窓口に提出すると、公費負担額の範囲内で費用が返金されます。',
      guide: '【次のステップ】\n① 県外で受診した妊婦健診の領収書・明細書をすべて保管しておく\n② 未使用の補助券も持参する\n③ ネウボラ窓口（あいプラザ等）で償還払いの申請書を記入\n④ 公費負担額の範囲内で後日振り込まれる\n【持ち物リスト】\n・県外受診分の領収書・明細書（原本）\n・未使用の妊婦健診補助券\n・母子手帳\n・振込先の銀行口座情報\n・印鑑\n【届出窓口】ネウボラはつかいち（あいプラザ内）☎ 0829-30-9188\n【注意】申請期限があるため、里帰りから戻ったら早めに手続きしましょう。',
      type: 'money', category: 'official', where: 'あいプラザ（子育て応援室）', money: '実費精算'
    });
  }

  // ---------- 家族・連絡 (family) ----------
  pushItem({
    date: addDays(dueDate, -180), label: '安定期以降', title: '両親への妊娠報告',
    description: '安定期（妊娠16週頃〜）に入ったら、両親や義両親に妊娠の報告をしましょう。サポートをお願いしたいことがあれば、この時に伝えておくとスムーズです。',
    guide: '【話し合っておくとよいこと】\n・出産予定日と現在の体調\n・産後のサポート（食事の差し入れ、上の子の世話など）をお願いできるか\n・里帰り出産をするかどうか\n・出産時の連絡方法（電話・LINE等）\n・入院中や産後の面会について希望\n【ポイント】\n・報告のタイミングは安定期（16週以降）が一般的\n・義両親への報告はパートナー経由がスムーズ\n・遠方の場合はビデオ通話もおすすめ',
    type: 'family', category: 'family', where: null, money: null
  });

  if (data.mamaWork === 'employed' || data.mamaWork === 'parttime') {
    pushItem({
      date: addDays(dueDate, -175), label: '安定期以降', title: '職場への妊娠報告・産休相談',
      description: '上司に妊娠を報告し、産休・育休の取得予定を相談しましょう。業務の引き継ぎ計画も早めに立てておくと安心です。',
      guide: '【次のステップ】\n① まず直属の上司に報告（安定期に入ってから）\n② 人事・総務部に産休・育休の届出書類を確認\n③ 産休開始日と復帰予定日を伝える\n④ 業務の引き継ぎ計画を作成\n⑤ 必要に応じて「母性健康管理指導事項連絡カード」を活用\n【伝えること】\n・出産予定日\n・産休・育休の取得希望期間\n・業務の引き継ぎについて\n・体調面で配慮してほしいこと\n【パパの育休】パパも育児休業を取得する場合は、同時に勤務先に相談を。「産後パパ育休（出生時育児休業）」は出生後8週間以内に最大4週間取得可能です。',
      type: 'family', category: 'family', where: '勤務先', money: null
    });
  }

  pushItem({
    date: addDays(dueDate, -84), label: '妊娠28週頃', title: '出産立会いについて夫婦で話し合い',
    description: '出産に立ち会うかどうか、夫婦でしっかり話し合いましょう。病院の立会いルール（コロナ対応含む）も事前に確認しておきましょう。',
    guide: '【話し合うポイント】\n・パパは立会いを希望するか？ママの希望は？\n・立会いの場合、分娩室に入るタイミング\n・立会い出産の場合、事前に「両親学級」への参加が必要な病院もある\n【病院に確認すること】\n・立会い出産は可能か（コロナ対応で制限がある場合も）\n・立会いの条件（両親学級の参加必須など）\n・帝王切開になった場合の立会い可否\n・ビデオ撮影の可否\n【次のステップ】出産予定の病院に電話で立会いルールを確認しましょう。',
    type: 'family', category: 'family', where: null, money: null
  });

  pushItem({
    date: addDays(dueDate, -70), label: '妊娠30週頃', title: '両親・義両親に出産時の希望を確認',
    description: '出産立会い・入院中の面会・産後のサポートなど、両家のご両親にどこまでお願いするか、希望を伝えて調整しましょう。',
    guide: '【話し合っておくこと】\n・陣痛が来たら誰に連絡するか\n・入院中の面会について（いつ来てほしいか、来なくてよいか）\n・産後の手伝い（食事作り・洗濯・上の子の世話など）\n・退院後の訪問タイミング\n・宿泊を伴うサポートの場合の期間\n【ポイント】\n・ママの体調と気持ちを最優先に考える\n・パパが両家の間に入って調整するとスムーズ\n・「ありがたいけど無理しないで」のスタンスが大事',
    type: 'family', category: 'family', where: null, money: null
  });

  if (data.childNum >= 2) {
    pushItem({
      date: addDays(dueDate, -42), label: '妊娠34週頃', title: '上の子の預け先を決める',
      description: '入院中や産後しばらくの間、上の子の世話をお願いする預け先（祖父母・ファミサポなど）を決めておきましょう。',
      guide: '【選択肢】\n① 祖父母（両家のどちらか）に依頼\n② ファミリー・サポート・センターを利用\n③ 一時保育（保育園の一時預かり）を利用\n\n【ファミリー・サポート・センター】\n・有償ボランティアによる子どもの預かり・送迎サービス\n・事前に会員登録が必要\n・本所（あいプラザ内）☎ 0829-34-0231\n・佐伯事務所 ☎ 0829-72-0868\n・大野事務所 ☎ 0829-55-3294\n・受付：月〜金 9:00〜17:00\n\n【次のステップ】\n① 預け先の候補を決める\n② ファミサポを利用する場合は早めに会員登録\n③ 上の子に「ママは赤ちゃんを産みに病院に行くけど、すぐ帰ってくるよ」と伝える\n④ 預け先の方に上の子のルーティン（食事・昼寝・好きな遊び等）を伝えておく',
      type: 'family', category: 'family', where: null, money: null
    });
  }

  pushItem({
    date: addDays(dueDate, -28), label: '妊娠36週頃', title: '出産報告リストの作成',
    description: '赤ちゃんが生まれたら報告する人のリストを作っておきましょう。職場・友人・親戚など、報告の優先順位と方法（電話・LINE等）を決めておくと産後慌てません。',
    guide: '【リストの作り方】\n① 報告する人を書き出す（両親・義両親・兄弟姉妹・職場・友人・親戚）\n② 優先順位をつける（第1報→両親、第2報→会社、第3報→友人…）\n③ 連絡方法を決める（電話・LINE・メール・SNS）\n④ テンプレートメッセージを事前に作っておく\n【テンプレート例】\n「○月○日○時○分に○gの元気な男の子/女の子が生まれました。母子ともに健康です。名前は○○です。」\n【ポイント】\n・産後はママが疲れているので、パパが連絡係を担当するのがおすすめ\n・SNSへの投稿は両親への報告が済んでからにしましょう',
    type: 'family', category: 'family', where: null, money: null
  });

  // ---------- 出産準備 (prepare) ----------
  pushItem({
    date: addDays(dueDate, -150), label: '安定期', title: '赤ちゃんの名前の候補をリストアップ',
    description: '夫婦で赤ちゃんの名前の候補を出し合いましょう。画数・読みやすさ・意味など、大切にしたいポイントを話し合い、候補をリストにしておくと楽です。',
    guide: '【次のステップ】\n① 夫婦それぞれが候補を5〜10個ずつ出す\n② 大切にしたいポイントを決める（響き・画数・意味・由来）\n③ お互いの候補を共有して話し合う\n④ 候補を3〜5個に絞っておく（最終決定は生まれてからでもOK）\n【名前を考えるヒント】\n・姓名判断サイトで画数を確認\n・漢字の意味・由来を調べる\n・声に出して呼んでみる（フルネームで違和感がないか）\n・イニシャルや略称も確認\n・名前ランキングを参考にしつつ、被りすぎないように\n【注意】出生届に使える漢字は「常用漢字」と「人名用漢字」のみです。',
    type: 'prepare', category: 'prepare', where: null, money: null
  });

  pushItem({
    date: addDays(dueDate, -56), label: '妊娠32週頃', title: '入院バッグの準備',
    description: '入院に必要な持ち物を準備しましょう。',
    guide: '【入院バッグの中身リスト】\n■ ママ用\n・前開きパジャマ（2〜3枚）\n・産褥ショーツ（3枚）\n・産褥パッド（病院で用意される場合も）\n・母乳パッド\n・授乳用ブラジャー\n・洗面用具（歯ブラシ・洗顔・シャンプー等）\n・スリッパ\n・飲み物（ペットボトル用ストローキャップが便利）\n・スマホ充電器・モバイルバッテリー\n・リップクリーム・保湿クリーム\n・退院時のママの服\n■ 赤ちゃん用\n・退院時の服（肌着＋カバーオール）\n・おくるみ\n・おむつ（数枚、病院で用意される場合も）\n■ その他\n・母子手帳、健康保険証、診察券\n・入院書類、印鑑\n・チャイルドシート（車で退院する方は車に設置済みか確認）\n【ポイント】玄関に置いておき、陣痛が来たらすぐ持ち出せるようにしましょう。',
    type: 'prepare', category: 'prepare', where: null, money: null
  });

  pushItem({
    date: addDays(dueDate, -56), label: '妊娠32週頃', title: 'ベビーベッド・チャイルドシートの準備',
    description: 'ベビーベッド（またはベビー布団）とチャイルドシートは早めに準備しましょう。チャイルドシートは退院時に必要です。レンタルも検討できます。',
    guide: '【次のステップ】\n① チャイルドシートを選ぶ（退院時に必須！法律で義務付け）\n② ベビーベッドを買うかレンタルするか決める\n③ 購入・レンタルの手配\n④ チャイルドシートは車に設置して操作に慣れておく\n\n【チャイルドシートの選び方】\n・新生児対応（0歳〜）の回転式が人気\n・ISOFIXタイプなら取り付けが簡単\n・予算目安：2〜5万円程度\n\n【ベビーベッドの選択肢】\n・購入：長く使うならコスパ◎\n・レンタル：短期間なら経済的（月2,000〜4,000円程度）\n・添い寝タイプのベッドインベッドもあり\n\n【購入場所の例】\n・西松屋、アカチャンホンポ、ベビーザらスなど\n・ネット通販（Amazon、楽天等）\n・リサイクルショップやフリマアプリも活用可',
    type: 'prepare', category: 'prepare', where: null, money: null
  });

  pushItem({
    date: addDays(dueDate, -42), label: '妊娠34週頃', title: 'ベビー服・おむつなど日用品の準備',
    description: '新生児用の肌着・カバーオール（5〜6枚）、おむつ（新生児用1パック）、おしりふき、ガーゼ、哺乳瓶、ミルクなど最低限の日用品を揃えましょう。',
    guide: '【最低限の準備リスト】\n■ 衣類\n・短肌着 5〜6枚\n・コンビ肌着 3〜4枚\n・カバーオール（2WAYオール）2〜3枚\n■ おむつ関連\n・紙おむつ（新生児用）1パック\n・おしりふき 2〜3パック\n・おむつ替えシート\n■ 授乳関連\n・哺乳瓶 1〜2本（母乳の場合も念のため）\n・粉ミルク（小缶またはスティックタイプ）\n・哺乳瓶用洗剤・消毒グッズ\n■ お風呂関連\n・ベビーバス（またはバスマット）\n・ベビーソープ\n・バスタオル 2〜3枚\n・ガーゼハンカチ 10枚程度\n■ その他\n・体温計（赤ちゃん用）\n・爪切り（赤ちゃん用ハサミタイプ）\n・鼻吸い器\n【ポイント】生まれてから必要になったものを買い足すスタイルがおすすめ。買いすぎ注意！',
    type: 'prepare', category: 'prepare', where: null, money: null
  });

  pushItem({
    date: addDays(dueDate, -42), label: '妊娠34週頃', title: '赤ちゃんを迎える部屋の整備',
    description: '赤ちゃんの寝る場所を決め、部屋を安全に整えましょう。温度管理（エアコン）、加湿器、遮光カーテンなどの環境を整えておくと安心です。',
    guide: '【チェックリスト】\n□ 赤ちゃんの寝る場所を決めた\n□ ベビーベッドまたは布団を設置した\n□ エアコン・暖房器具の点検（室温は20〜25℃が目安）\n□ 加湿器を用意（湿度は50〜60%が目安）\n□ 遮光カーテンの設置を検討\n□ コンセントカバーを付けた\n□ 角のある家具にクッション材を付けた\n□ 床にタバコ・小物が落ちていないか確認\n□ ペットがいる場合の対策を考えた\n□ 赤ちゃんのお世話グッズをまとめて置く場所を決めた\n【ポイント】赤ちゃんは生後すぐには動きませんが、数ヶ月後の安全対策も先に考えておくと楽です。',
    type: 'prepare', category: 'prepare', where: null, money: null
  });

  pushItem({
    date: addDays(dueDate, -42), label: '妊娠34週頃', title: 'バースプラン（出産計画）を病院に伝える',
    description: '陣痛中の過ごし方、痛み止め（無痛分娩）の希望、立会い出産の有無、カンガルーケアの希望など、出産の希望を病院に伝えましょう。',
    guide: '【バースプランに書くこと】\n・陣痛中の過ごし方（音楽・アロマ・自由な姿勢など）\n・無痛分娩（硬膜外麻酔）の希望の有無\n・立会い出産の有無、立会い者\n・分娩時の撮影について\n・臍帯を切りたいか（パパが切りたい場合など）\n・カンガルーケア（出生直後の肌と肌の触れ合い）の希望\n・初乳の授乳方法\n・赤ちゃんの処置について\n\n【次のステップ】\n① 病院のバースプラン用紙をもらう（ない場合は自分で作成）\n② 夫婦で話し合って記入\n③ 妊婦健診の時に担当医・助産師に渡す\n【注意】緊急帝王切開など状況により希望通りにならないこともあります。「できればお願いしたい」というスタンスで。',
    type: 'prepare', category: 'prepare', where: '出産予定の病院', money: null
  });

  pushItem({
    date: addDays(dueDate, -28), label: '妊娠36週頃', title: '陣痛タクシーの登録',
    description: '陣痛が来た時に備えて、陣痛タクシー（妊婦対応タクシー）に事前登録しておきましょう。自宅から病院までのルートと所要時間も確認を。',
    guide: '【廿日市市で利用できる陣痛タクシー】\n\n① カープタクシー（廿日市エリア対応）\n・マタニティタクシー（破水対応シート有）\n・通常料金、登録料なし\n・☎ 082-255-3211\n\n② つばめ交通（広島市・廿日市市対応）\n・事前登録制、最優先手配\n・登録後に配車センターへ電話\n・☎ 082-221-1955（配車）\n・Web登録：tsubame.co.jp\n\n③ フォーブル（ママキャブサービス）\n・電話で事前登録\n・ベビーシート無料貸出あり\n・☎ 082-878-0001\n\n④ 第一交通（ママサポートタクシー）\n・電話またはWeb登録（Web登録は3〜7日かかる）\n・助産師研修を受けたドライバー\n\n【次のステップ】\n① 上記のうち2社以上に事前登録する（1社だけだと混雑時に来ない場合がある）\n② 配車アプリ「GO」もバックアップとしてインストール\n③ 自宅から病院までのルートと所要時間を確認\n④ タクシー会社の電話番号をスマホに登録しておく',
    type: 'prepare', category: 'prepare', where: null, money: null
  });

  // ---------- 生活・お金 (life) ----------
  pushItem({
    date: addDays(dueDate, -160), label: '妊娠中期', title: '出産費用の概算と家計の確認',
    description: '出産費用の目安は50〜70万円程度（出産育児一時金50万円で大半はカバー可能）。入院日数や個室利用で差が出ます。病院に概算を確認しておきましょう。',
    guide: '【次のステップ】\n① 出産予定の病院に「出産費用の概算」を聞く\n② 出産育児一時金（50万円）との差額を計算\n③ 差額分の貯蓄があるか確認\n\n【費用の目安】\n・自然分娩：45〜65万円（出産一時金でほぼカバー可能）\n・帝王切開：50〜80万円（保険適用部分あり。高額療養費制度も使える）\n・無痛分娩：＋10〜20万円程度\n・個室利用：＋1日5,000〜15,000円\n\n【節約のポイント】\n・直接支払制度を使えば退院時の立替負担が少ない\n・帝王切開は「限度額適用認定証」を事前に取得しておくと窓口負担が軽減\n・医療費控除（確定申告）で税金が一部還付される場合も\n\n【限度額適用認定証の取得先】加入している健康保険組合または市役所（国保の場合）',
    type: 'life', category: 'life', where: null, money: null
  });

  pushItem({
    date: addDays(dueDate, -150), label: '安定期', title: '保険の見直し（学資保険・生命保険の検討）',
    description: '子どもの教育費に備えた学資保険や、家族が増えることに伴う生命保険の見直しを検討しましょう。出産前に加入した方が有利な場合もあります。',
    guide: '【相談先の選択肢】\n① 保険ショップ（無料相談）\n・ほけんの窓口、保険見直し本舗など\n・複数社の保険を比較してもらえる\n・廿日市ゆめタウンやイオンモール内にも店舗あり\n\n② ファイナンシャルプランナー（FP）に相談\n・家計全体を見て保険を含めたアドバイスをもらえる\n・「保険マンモス」「保険のビュッフェ」等で無料FP相談を予約できる\n\n③ 加入中の保険会社の担当者に相談\n\n【検討すべき保険】\n・学資保険：子どもの教育費を計画的に貯める（返戻率を比較）\n・生命保険：家族が増えたら保障額の見直し\n・医療保険：帝王切開にも備えられるか確認\n\n【次のステップ】\n① 現在加入中の保険を確認（保険証券を引っ張り出す）\n② 保険ショップまたはFPに無料相談の予約を入れる\n③ 夫婦で出席して相談する\n\n【注意】妊娠中は医療保険の新規加入に制限がかかる場合があります。早めの相談がおすすめです。',
    type: 'life', category: 'life', where: null, money: null
  });

  if (data.birthPlace === 'satogaeri') {
    pushItem({
      date: addDays(dueDate, -84), label: '妊娠28週頃', title: '里帰りの移動手段・時期を計画',
      description: '里帰り先への移動手段（車・新幹線・飛行機）と時期を決めましょう。航空会社は妊娠36週以降は医師の診断書が必要な場合があります。',
      guide: '【次のステップ】\n① 里帰りの時期を決める（一般的には妊娠34〜36週頃）\n② 移動手段を決める\n③ 里帰り先の産院に分娩予約を入れる（早めに！）\n④ 紹介状を現在の産院に依頼する\n\n【移動手段の注意点】\n・飛行機：妊娠36週以降は医師の診断書が必要（航空会社による）。出産予定日の28日以内は搭乗制限の場合あり\n・新幹線：通路側の席がおすすめ。多目的室の場所を確認\n・車：2時間ごとに休憩。シートベルトは腰骨の上を通す\n\n【里帰り先でやること】\n・里帰り先の産院に母子手帳・紹介状を持参\n・廿日市市の妊婦健診補助券は県外では使えないので、領収書を保管（後日償還払い）',
      type: 'life', category: 'life', where: null, money: null
    });
  }

  pushItem({
    date: addDays(dueDate, -30), label: '妊娠後期', title: '写真スタジオ・ニューボーンフォトの検討',
    description: '生まれて間もない赤ちゃんの写真（ニューボーンフォト）を撮りたい場合は、産前に予約しておきましょう。マタニティフォトもこの時期がおすすめです。',
    guide: '【次のステップ】\n① マタニティフォトを撮るか検討（妊娠30〜36週頃がベスト）\n② ニューボーンフォトを撮るか検討（生後5〜14日が最適期）\n③ スタジオや出張カメラマンを探す\n④ 産前に予約を入れる（出産予定日の1〜2ヶ月前に）\n\n【費用の目安】\n・マタニティフォト：1〜3万円程度\n・ニューボーンフォト：2〜5万円程度（出張の場合＋交通費）\n・スタジオ撮影（お宮参り・百日等）：3〜5万円程度\n\n【探し方】\n・「ニューボーンフォト 広島」でネット検索\n・fotowa（フォトワ）やOurPhotoで出張カメラマンを探す\n・スタジオマリオ、スタジオアリスなどの大手チェーンも対応\n\n【注意】ニューボーンフォトは生後2週間以内がベストなので、産前に予約しておく必要があります。出産後すぐに撮影日を連絡するフローを確認しておきましょう。',
    type: 'life', category: 'life', where: null, money: null
  });

  pushItem({
    date: addDays(dueDate, 14), label: '産後', title: '赤ちゃんの名前を最終決定',
    description: '出生届の提出期限（14日以内）までに、赤ちゃんの名前を最終決定しましょう。候補リストから夫婦で話し合って決めてください。',
    guide: '【次のステップ】\n① 事前に用意した候補リストを見直す\n② 実際に赤ちゃんの顔を見てイメージを確認\n③ 夫婦で最終的に1つに決める\n④ 出生届に記入して提出（14日以内）\n\n【最終確認ポイント】\n・戸籍に使える漢字か（常用漢字＋人名用漢字のみ）\n・フルネームで声に出して呼んでみる\n・姓名判断が気になる場合はサイトで確認\n・兄弟がいる場合は、兄弟の名前との統一感\n\n【注意】一度出生届を出すと名前の変更は家庭裁判所の許可が必要になり、非常に難しくなります。慎重に決めましょう。',
    type: 'prepare', category: 'prepare', where: null, money: null, highlight: true
  });

  pushItem({
    date: addDays(dueDate, 21), label: '産後2〜3週間', title: '内祝い（お返し）の候補をリサーチ',
    description: '出産祝いをいただいた方へのお返し（内祝い）の品を検討しましょう。一般的には半額〜3分の1程度が目安です。カタログギフトやお菓子が人気です。',
    guide: '【次のステップ】\n① 出産祝いをいただいた方のリストを作る（贈り主・金額・品物を記録）\n② お返しの予算を決める（いただいた金額の半額〜3分の1が目安）\n③ 品物を選ぶ（カタログギフト、お菓子、タオルなどが人気）\n④ 産後1ヶ月〜2ヶ月以内に発送\n\n【内祝いの選び方】\n・カタログギフト：相手が好きなものを選べるので失敗が少ない\n・名入れギフト（お菓子・タオル等）：赤ちゃんの名前のお披露目にも\n・消えもの（食品・洗剤等）：もらって困らない\n\n【注文先】\n・シャディ、ベルメゾン、たまひよ内祝い等のオンラインショップ\n・百貨店の内祝いコーナー\n\n【注意】のし紙は「内祝」、名前は赤ちゃんの名前（読みがなをふる）を使います。',
    type: 'life', category: 'life', where: null, money: null
  });

  pushItem({
    date: addMonths(dueDate, 1), label: '産後1ヶ月頃', title: 'お宮参りの計画',
    description: '生後1ヶ月頃に行うお宮参り（初宮参り）の計画を立てましょう。神社の選定、衣装の準備、写真撮影、食事会の手配などを決めておきましょう。',
    guide: '【次のステップ】\n① 神社を選ぶ\n② 日程を決める（生後30〜33日頃が目安だが、体調優先でOK）\n③ 衣装を準備する（レンタルまたは購入）\n④ 写真撮影の予約\n⑤ 食事会の手配（必要に応じて）\n\n【廿日市市の代表的な神社】\n・速谷神社（はやたにじんじゃ）\n  住所：廿日市市上平良308-1\n  予約不要で祈祷可能（8:00〜17:00）\n  安芸国総鎮守、交通安全の神様としても有名\n\n・厳島神社（いつくしまじんじゃ）\n  世界遺産の格式高いお宮参り\n  宮島へのフェリー移動が必要\n\n【衣装について】\n・赤ちゃん：白い内着の上に祝い着（掛け着）を掛ける\n・レンタル：5,000〜15,000円程度\n・写真スタジオで撮影＋衣装レンタルがセットのプランもあり\n\n【費用の目安】\n・祈祷料（初穂料）：5,000〜10,000円\n・衣装レンタル：5,000〜15,000円\n・写真撮影：スタジオ3〜5万円 / 出張2〜4万円\n・食事会：1人3,000〜5,000円程度',
    type: 'life', category: 'life', where: null, money: null
  });

  // ソート
  timeline.sort((a, b) => a.date - b.date);

  // localStorage からチェック状態・担当者を復元
  const saved = loadCheckState();
  if (saved) {
    timeline.forEach(item => {
      if (saved[item.id] !== undefined) {
        // 新フォーマット（オブジェクト）と旧フォーマット（boolean）の両方に対応
        if (typeof saved[item.id] === 'object') {
          item.done = saved[item.id].done;
          item.assignee = saved[item.id].assignee || '';
          item.memo = saved[item.id].memo || '';
        } else {
          item.done = saved[item.id];
        }
      }
    });
  }

  // 出産済みの場合、妊娠初期のタスクは自動チェック
  if (data.pregnancyStatus === 'after') {
    timeline.forEach(item => {
      if (item.date <= data.dueDate && (item.category === 'official')) {
        item.done = true;
      }
    });
  }

  return timeline;
}

// ========== localStorage ==========
function saveCheckState() {
  const state = {};
  currentTimeline.forEach(item => {
    state[item.id] = { done: item.done, assignee: item.assignee || '', memo: item.memo || '' };
  });
  localStorage.setItem('hatsumamanavi_checks', JSON.stringify(state));
}

function loadCheckState() {
  try {
    const raw = localStorage.getItem('hatsumamanavi_checks');
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

// ========== カテゴリ定義 ==========
const CATEGORIES = {
  all: { label: 'すべて', dot: '' },
  official: { label: '行政手続き', dot: 'action' },
  prepare: { label: '出産準備', dot: 'prepare' },
  family: { label: '家族・連絡', dot: 'family' },
  life: { label: '生活・お金', dot: 'life' }
};

// ========== タイムライン描画 ==========
function renderTimeline() {
  const filtered = currentTimeline.filter(item => {
    const statusMatch = activeStatusFilter === 'all' ||
      (activeStatusFilter === 'done' && item.done) ||
      (activeStatusFilter === 'todo' && !item.done);
    const catMatch = activeCategoryFilter === 'all' || item.category === activeCategoryFilter;
    const assigneeMatch = activeAssigneeFilter === 'all' ||
      (activeAssigneeFilter === 'unassigned' && !item.assignee) ||
      item.assignee === activeAssigneeFilter;
    return statusMatch && catMatch && assigneeMatch;
  });

  const list = document.getElementById('timelineList');
  list.innerHTML = filtered.map(item => {
    const guideHtml = item.guide ? `
      <div class="timeline-guide-toggle" onclick="toggleGuide('${item.id}')">
        <span class="guide-toggle-icon" id="guide-icon-${item.id}">&#x25B6;</span> 詳しいやり方を見る
      </div>
      <div class="timeline-guide" id="guide-${item.id}" style="display:none;">
        <div class="timeline-guide-content">${item.guide.replace(/\n/g, '<br>')}</div>
      </div>
    ` : '';

    const assigneeHtml = `
      <div class="timeline-assignee">
        <button class="assignee-btn${item.assignee === 'mama' ? ' active mama' : ''}" onclick="setAssignee('${item.id}','mama')" title="ママ担当">&#x1F469; ママ</button>
        <button class="assignee-btn${item.assignee === 'papa' ? ' active papa' : ''}" onclick="setAssignee('${item.id}','papa')" title="パパ担当">&#x1F468; パパ</button>
        <button class="assignee-btn${item.assignee === 'both' ? ' active both' : ''}" onclick="setAssignee('${item.id}','both')" title="ふたりで">&#x1F46B; ふたりで</button>
      </div>
    `;

    const escapedMemo = (item.memo || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    const memoDisplayText = (item.memo || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\n/g,'<br>');
    const memoHtml = item.memo ?
      `<div class="task-memo" id="memo-display-${item.id}" onclick="editMemo('${item.id}')">
        <div class="task-memo-label">&#x1F4DD; メモ</div>
        <div class="task-memo-text">${memoDisplayText}</div>
      </div>
      <div class="task-memo-edit" id="memo-edit-${item.id}" style="display:none;">
        <textarea class="task-memo-input" id="memo-input-${item.id}" rows="3">${escapedMemo}</textarea>
        <div class="task-memo-actions">
          <button class="task-memo-save" onclick="saveMemo('${item.id}')">保存</button>
          <button class="task-memo-cancel" onclick="cancelMemo('${item.id}')">キャンセル</button>
          <button class="task-memo-delete" onclick="deleteMemo('${item.id}')">削除</button>
        </div>
      </div>` :
      `<div class="task-memo" id="memo-display-${item.id}" style="display:none;"></div>
      <div class="task-memo-edit" id="memo-edit-${item.id}" style="display:none;">
        <textarea class="task-memo-input" id="memo-input-${item.id}" rows="3" placeholder="メモを入力..."></textarea>
        <div class="task-memo-actions">
          <button class="task-memo-save" onclick="saveMemo('${item.id}')">保存</button>
          <button class="task-memo-cancel" onclick="cancelMemo('${item.id}')">キャンセル</button>
        </div>
      </div>`;

    return `
    <div class="timeline-item${item.highlight ? ' highlight' : ''}${item.done ? ' done' : ''}" data-id="${item.id}">
      <div class="timeline-card ${item.type}">
        <div class="timeline-card-header">
          <div class="timeline-check${item.done ? ' checked' : ''}" onclick="toggleTimelineCheck('${item.id}')">
            ${item.done ? '&#x2713;' : ''}
          </div>
          <div class="timeline-card-body">
            <div class="timeline-date">${item.label}</div>
            <h4>${item.title}</h4>
            <p>${item.description}</p>
            ${item.money ? `<span class="timeline-amount">&#x1F4B0; ${item.money}</span>` : ''}
            ${item.where ? `<span class="timeline-where">&#x1F4CD; ${item.where}</span>` : ''}
            ${guideHtml}
            ${memoHtml}
            <div class="timeline-card-actions">
              ${assigneeHtml}
              <button class="timeline-ask-ai" onclick="askAiAbout('${item.id}')">&#x1F916; AIに質問</button>
              <button class="task-memo-btn${item.memo ? ' has-memo' : ''}" onclick="toggleMemoEdit('${item.id}')">&#x1F4DD; メモ</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
  }).join('');

  renderProgress();
  renderFilterTabs();
}

// ========== ガイドの展開/折りたたみ ==========
function toggleGuide(id) {
  const guide = document.getElementById(`guide-${id}`);
  const icon = document.getElementById(`guide-icon-${id}`);
  if (guide.style.display === 'none') {
    guide.style.display = 'block';
    icon.innerHTML = '&#x25BC;';
  } else {
    guide.style.display = 'none';
    icon.innerHTML = '&#x25B6;';
  }
}

// ========== メモ機能 ==========
function toggleMemoEdit(id) {
  var editEl = document.getElementById('memo-edit-' + id);
  var displayEl = document.getElementById('memo-display-' + id);
  if (editEl.style.display === 'none') {
    editEl.style.display = 'block';
    displayEl.style.display = 'none';
    var input = document.getElementById('memo-input-' + id);
    input.focus();
  } else {
    editEl.style.display = 'none';
    var item = currentTimeline.find(function(i) { return i.id === id; });
    if (item && item.memo) displayEl.style.display = 'block';
  }
}

function editMemo(id) {
  var editEl = document.getElementById('memo-edit-' + id);
  var displayEl = document.getElementById('memo-display-' + id);
  editEl.style.display = 'block';
  displayEl.style.display = 'none';
  var input = document.getElementById('memo-input-' + id);
  input.focus();
}

function saveMemo(id) {
  var input = document.getElementById('memo-input-' + id);
  var text = input.value.trim();
  var item = currentTimeline.find(function(i) { return i.id === id; });
  if (item) {
    item.memo = text;
    saveCheckState();
    renderTimeline();
  }
}

function cancelMemo(id) {
  var item = currentTimeline.find(function(i) { return i.id === id; });
  var editEl = document.getElementById('memo-edit-' + id);
  var displayEl = document.getElementById('memo-display-' + id);
  editEl.style.display = 'none';
  if (item && item.memo) {
    displayEl.style.display = 'block';
    document.getElementById('memo-input-' + id).value = item.memo;
  }
}

function deleteMemo(id) {
  var item = currentTimeline.find(function(i) { return i.id === id; });
  if (item) {
    item.memo = '';
    saveCheckState();
    renderTimeline();
  }
}

// ========== 担当者の設定 ==========
function setAssignee(id, role) {
  const item = currentTimeline.find(i => i.id === id);
  if (item) {
    item.assignee = item.assignee === role ? '' : role;
    saveCheckState();
    renderTimeline();
  }
}

function renderProgress() {
  const total = currentTimeline.length;
  const done = currentTimeline.filter(i => i.done).length;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;

  document.getElementById('progressSummary').innerHTML = `
    <div class="progress-info">
      <div class="count">${done}<small> / ${total}</small></div>
      <div class="label">完了</div>
    </div>
    <div class="progress-bar-wrap">
      <div class="progress-bar-track">
        <div class="progress-bar-fill" style="width:${pct}%"></div>
      </div>
      <div class="progress-bar-label">${pct}% 完了 &#x2014; ${total - done}件が残っています</div>
    </div>
  `;
}

function renderFilterTabs() {
  const counts = { all: currentTimeline.length };
  currentTimeline.forEach(item => {
    counts[item.category] = (counts[item.category] || 0) + 1;
  });

  // フィルター状態を維持して再描画
  const tabs = document.getElementById('filterTabs');
  tabs.innerHTML = Object.entries(CATEGORIES).map(([key, val]) => {
    const count = counts[key] || 0;
    if (key !== 'all' && count === 0) return '';
    return `<button class="filter-tab${activeCategoryFilter === key ? ' active' : ''}" onclick="filterByCategory('${key}')">
      ${val.dot ? `<span class="category-dot ${val.dot}"></span>` : ''}${val.label}<span class="tab-count">${count}</span>
    </button>`;
  }).join('');
}

// ========== フィルター ==========
function filterByCategory(cat) {
  activeCategoryFilter = cat;
  renderTimeline();
}

function filterByStatus(status) {
  activeStatusFilter = status;
  document.querySelectorAll('.status-filter').forEach(el => {
    el.classList.toggle('active', el.dataset.status === status);
  });
  renderTimeline();
}

function filterByAssignee(assignee) {
  activeAssigneeFilter = assignee;
  document.querySelectorAll('.assignee-filter').forEach(el => {
    el.classList.toggle('active', el.dataset.assignee === assignee);
  });
  renderTimeline();
}

// ========== チェックボックス ==========
function toggleTimelineCheck(id) {
  const item = currentTimeline.find(i => i.id === id);
  if (item) {
    item.done = !item.done;
    saveCheckState();
    renderTimeline();
  }
}

// ========== フォームデータの保存・復元 ==========
function saveFormData(data) {
  const saveable = {
    dueDate: data.dueDate.toISOString(),
    pregnancyStatus: data.pregnancyStatus,
    mamaWork: data.mamaWork,
    papaWork: data.papaWork,
    insurance: data.insurance,
    birthPlace: data.birthPlace,
    childNum: data.childNum,
    income: data.income
  };
  localStorage.setItem('hatsumamanavi_formdata', JSON.stringify(saveable));
}

function loadFormData() {
  try {
    const raw = localStorage.getItem('hatsumamanavi_formdata');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    parsed.dueDate = new Date(parsed.dueDate);
    // 日付が無効な場合はnullを返す
    if (isNaN(parsed.dueDate.getTime())) return null;
    // 必須フィールドが欠けていたらnullを返す
    if (!parsed.pregnancyStatus || !parsed.mamaWork || !parsed.papaWork || !parsed.insurance) return null;
    return parsed;
  } catch (e) {
    return null;
  }
}

function clearFormData() {
  localStorage.removeItem('hatsumamanavi_formdata');
  localStorage.removeItem('hatsumamanavi_checks');
}

// ========== 結果表示 ==========
function showResults() {
  const data = getFormData();
  currentFormData = data;
  saveFormData(data);
  renderResults(data);
}

function renderResults(data) {
  currentFormData = data;
  const benefits = calculateBenefits(data);
  currentTimeline = generateTimeline(data);

  const totalFixed = benefits.reduce((sum, b) => sum + (b.amount || 0), 0);

  document.getElementById('resultsSummary').innerHTML = `
    <h2>&#x1F389; ${formatDate(data.dueDate)} 出産予定のあなたへ</h2>
    <p>廿日市市で受けられるサポートをまとめました</p>
    <div class="total-amount">
      約 ${Math.floor(totalFixed / 10000).toLocaleString()}<small>万円〜</small>
    </div>
    <p>確定金額の合計です。収入に応じた手当を含めるとさらに増えます。</p>
  `;

  const fixedBenefits = benefits.filter(b => b.amount);
  document.getElementById('supportCards').innerHTML = fixedBenefits.map(b => `
    <div class="support-card">
      <div class="support-card-icon">${b.icon}</div>
      <h4>${b.name}</h4>
      <div class="amount">${b.amount >= 10000 ? Math.floor(b.amount / 10000) + '<small>万円</small>' : b.amount.toLocaleString() + '<small>円</small>'}</div>
      <p>${b.timing}</p>
    </div>
  `).join('');

  activeStatusFilter = 'all';
  activeCategoryFilter = 'all';
  activeAssigneeFilter = 'all';

  // フィルターボタンのactive状態をリセット
  document.querySelectorAll('.status-filter').forEach(el => {
    el.classList.toggle('active', el.dataset.status === 'all');
  });
  document.querySelectorAll('.assignee-filter').forEach(el => {
    el.classList.toggle('active', el.dataset.assignee === 'all');
  });

  renderTimeline();

  // UI切り替え
  document.getElementById('formHero').style.display = 'none';
  document.getElementById('formSection').style.display = 'none';
  document.getElementById('resultsSection').style.display = 'block';
  document.getElementById('chatFab').classList.remove('hidden');

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ========== リスタート ==========
function restart() {
  clearFormData();

  // グローバル状態をリセット
  currentTimeline = [];
  currentFormData = null;
  activeStatusFilter = 'all';
  activeCategoryFilter = 'all';
  activeAssigneeFilter = 'all';
  chatMessages = [];
  chatContext = null;

  // フォーム入力をリセット
  document.getElementById('dueDate').value = '';
  document.querySelectorAll('input[type="radio"]').forEach(el => {
    el.checked = el.hasAttribute('checked');
  });
  const incomeSelect = document.getElementById('income');
  if (incomeSelect) incomeSelect.selectedIndex = 1; // 400〜600万円

  // デフォルトの予定日を設定
  const d = new Date();
  d.setMonth(d.getMonth() + 6);
  document.getElementById('dueDate').value = d.toISOString().split('T')[0];

  // チャットメッセージ欄をリセット
  const chatMsgs = document.getElementById('chatMessages');
  if (chatMsgs) {
    chatMsgs.innerHTML = '<div class="chat-msg assistant">こんにちは！廿日市市の妊娠・出産について、何でも聞いてください。タイムラインの項目について詳しく知りたい場合は、各カードの「AIに質問」ボタンからも相談できます。</div>';
  }

  // UI切り替え
  document.getElementById('formHero').style.display = '';
  document.getElementById('formSection').style.display = '';
  document.getElementById('resultsSection').style.display = 'none';
  document.getElementById('chatFab').classList.add('hidden');
  document.getElementById('chatPanel').classList.remove('open');
  goToStep(1);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ========== AIチャット ==========
function toggleChat() {
  const panel = document.getElementById('chatPanel');
  const fab = document.getElementById('chatFab');
  const isOpen = panel.classList.toggle('open');
  fab.style.display = isOpen ? 'none' : '';

  if (isOpen && !getApiKey()) {
    openApiKeyModal();
  }
}

function askAiAbout(id) {
  const item = currentTimeline.find(i => i.id === id);
  if (!item) return;

  chatContext = item;

  // チャットを開く
  const panel = document.getElementById('chatPanel');
  const fab = document.getElementById('chatFab');
  if (!panel.classList.contains('open')) {
    panel.classList.add('open');
    fab.style.display = 'none';
  }

  if (!getApiKey()) {
    openApiKeyModal();
    return;
  }

  // コンテキスト付きメッセージを追加
  const contextMsg = `「${item.title}」について詳しく教えてください。`;
  appendChatMessage('user', contextMsg);
  callClaudeAPI(contextMsg);
}

function handleChatKey(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendChat();
  }
}

function sendChat() {
  const input = document.getElementById('chatInput');
  const text = input.value.trim();
  if (!text) return;

  if (!getApiKey()) {
    openApiKeyModal();
    return;
  }

  input.value = '';
  input.style.height = 'auto';
  appendChatMessage('user', text);
  callClaudeAPI(text);
}

function appendChatMessage(role, content) {
  chatMessages.push({ role, content });
  const container = document.getElementById('chatMessages');
  const div = document.createElement('div');
  div.className = `chat-msg ${role}`;
  div.textContent = content;
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
}

async function callClaudeAPI(userMessage) {
  const apiKey = getApiKey();
  if (!apiKey) return;

  const sendBtn = document.getElementById('chatSend');
  const typing = document.getElementById('chatTyping');
  sendBtn.disabled = true;
  typing.classList.add('visible');

  // システムプロンプト構築
  const systemPrompt = buildSystemPrompt();

  // メッセージ履歴（system除く）
  const messages = chatMessages
    .filter(m => m.role !== 'system')
    .map(m => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content
    }));

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-5-20250929',
        max_tokens: 1024,
        system: systemPrompt,
        messages: messages
      })
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.error?.message || `API Error: ${response.status}`);
    }

    const data = await response.json();
    const assistantText = data.content?.[0]?.text || '回答を取得できませんでした。';
    appendChatMessage('assistant', assistantText);
  } catch (err) {
    appendChatMessage('system', `エラー: ${err.message}`);
  } finally {
    sendBtn.disabled = false;
    typing.classList.remove('visible');
    chatContext = null;
  }
}

function buildSystemPrompt() {
  let prompt = `あなたは「はつママナビ」のAIアシスタントです。広島県廿日市市の妊娠・出産に関する質問に、やさしく分かりやすく回答してください。

## 廿日市市の主な制度情報
- 出産育児一時金: 50万円（健康保険から。直接支払制度で病院が手続き）
- 出産応援給付金: 5万円（妊娠届出時に保健師面談後に申請。振込まで4〜5ヶ月）
- 子育て応援給付金: 5万円（産後2ヶ月頃の保健師訪問・面談後に申請）
- 児童手当: 0〜3歳は月15,000円（第3子以降は30,000円）。2024年改正で所得制限撤廃
- こども医療費助成: 18歳まで医療費自己負担を助成
- 妊婦健診: 14回分の補助券あり（県外受診は償還払い）
- 妊婦歯科健診: 無料（補助券使用）
- 産前産後サポートセンター: 地御前、骨盤ケア・産後ヨガなど
- 出産手当金: 社会保険加入の会社員ママ対象。産前42日・産後56日分の給与の約2/3
- 育児休業給付金: 雇用保険加入者対象。育休中の給与の67%（半年後は50%）

## 相談窓口
- 廿日市市役所 代表: 0829-20-0001
- 子育て応援室（保健係）: 0829-30-9188
- こども課（児童係）: 0829-30-9153
- 受付: 月〜金 8:30〜17:00

## 回答のルール
- 日本語で回答
- 専門用語はかみ砕いて説明
- 不確かな情報は「市役所に確認をおすすめします」と案内
- 300文字程度で簡潔に回答`;

  if (currentFormData) {
    prompt += `\n\n## ユーザー情報
- 出産予定日: ${formatDate(currentFormData.dueDate)}
- 状況: ${currentFormData.pregnancyStatus === 'before' ? '妊娠中' : '出産済み'}
- 出産する方の働き方: ${currentFormData.mamaWork}
- パートナーの働き方: ${currentFormData.papaWork}
- 健康保険: ${currentFormData.insurance === 'shakai' ? '社会保険' : '国民健康保険'}
- 出産場所: ${currentFormData.birthPlace === 'local' ? '廿日市市内・広島県内' : '里帰り出産（県外）'}
- 第${currentFormData.childNum}子`;
  }

  if (chatContext) {
    prompt += `\n\n## 現在の質問コンテキスト
ユーザーは以下のタスクについて質問しています:
- タスク: ${chatContext.title}
- 詳細: ${chatContext.description}
${chatContext.where ? `- 場所: ${chatContext.where}` : ''}
${chatContext.money ? `- 金額: ${chatContext.money}` : ''}
この内容に関連した回答をしてください。`;
  }

  return prompt;
}

// ========== APIキー管理 ==========
function getApiKey() {
  return localStorage.getItem('hatsumamanavi_api_key') || '';
}

function openApiKeyModal() {
  document.getElementById('apiKeyModal').classList.add('open');
  document.getElementById('apiKeyInput').value = getApiKey();
}

function closeApiKeyModal() {
  document.getElementById('apiKeyModal').classList.remove('open');
}

function saveApiKey() {
  const key = document.getElementById('apiKeyInput').value.trim();
  if (!key) {
    alert('APIキーを入力してください');
    return;
  }
  localStorage.setItem('hatsumamanavi_api_key', key);
  closeApiKeyModal();
}

// ========== 夫婦間同期 ==========
let pendingSyncData = null;

function generateSyncData() {
  if (!currentFormData || !currentTimeline.length) return null;

  const checks = {};
  currentTimeline.forEach(function(item) {
    if (item.done || item.assignee || item.memo) {
      var entry = { d: item.done, a: item.assignee || '' };
      if (item.memo) entry.m = item.memo;
      checks[item.id] = entry;
    }
  });

  return {
    f: {
      d: currentFormData.dueDate.toISOString().split('T')[0],
      ps: currentFormData.pregnancyStatus,
      mw: currentFormData.mamaWork,
      pw: currentFormData.papaWork,
      ins: currentFormData.insurance,
      bp: currentFormData.birthPlace,
      cn: currentFormData.childNum,
      inc: currentFormData.income
    },
    c: checks
  };
}

function generateSyncCode() {
  const data = generateSyncData();
  if (!data) return null;

  var json = JSON.stringify(data);
  return LZString.compressToEncodedURIComponent(json);
}

function parseSyncCode(code) {
  if (!code || typeof code !== 'string') return null;
  var trimmed = code.trim();
  if (!trimmed) return null;

  try {
    var json = LZString.decompressFromEncodedURIComponent(trimmed);
    if (!json) return null;

    var data = JSON.parse(json);
    if (!data.f || !data.f.d || !data.f.ps || !data.f.mw || !data.f.pw || !data.f.ins) return null;

    var dueDate = new Date(data.f.d);
    if (isNaN(dueDate.getTime())) return null;

    return {
      formData: {
        dueDate: dueDate,
        pregnancyStatus: data.f.ps,
        mamaWork: data.f.mw,
        papaWork: data.f.pw,
        insurance: data.f.ins,
        birthPlace: data.f.bp || 'local',
        childNum: data.f.cn || 1,
        income: data.f.inc || '400to600'
      },
      checks: data.c || {}
    };
  } catch (e) {
    return null;
  }
}

function showSyncConfirmModal(syncData) {
  pendingSyncData = syncData;

  const fd = syncData.formData;
  const checkEntries = Object.values(syncData.checks);
  const doneCount = checkEntries.filter(function(c) { return c.d; }).length;
  const assignedCount = checkEntries.filter(function(c) { return c.a; }).length;
  const memoCount = checkEntries.filter(function(c) { return c.m; }).length;

  const workLabels = {
    employed: '会社員・公務員', parttime: 'パート・アルバイト',
    selfemployed: '自営業', homemaker: '専業主婦・主夫'
  };

  document.getElementById('syncSummary').innerHTML =
    '<div class="sync-data-summary">' +
      '<div class="sync-data-row"><span>出産予定日</span><strong>' + formatDate(fd.dueDate) + '</strong></div>' +
      '<div class="sync-data-row"><span>状況</span><strong>' + (fd.pregnancyStatus === 'before' ? '妊娠中' : '出産済み') + '</strong></div>' +
      '<div class="sync-data-row"><span>出産する方</span><strong>' + (workLabels[fd.mamaWork] || fd.mamaWork) + '</strong></div>' +
      '<div class="sync-data-row"><span>パートナー</span><strong>' + (workLabels[fd.papaWork] || fd.papaWork) + '</strong></div>' +
      '<div class="sync-data-row"><span>完了タスク</span><strong>' + doneCount + '件</strong></div>' +
      '<div class="sync-data-row"><span>担当割り当て済み</span><strong>' + assignedCount + '件</strong></div>' +
      '<div class="sync-data-row"><span>メモ</span><strong>' + memoCount + '件</strong></div>' +
    '</div>';

  document.getElementById('syncModal').classList.add('open');
}

function applySyncData() {
  if (!pendingSyncData) return;

  const fd = pendingSyncData.formData;
  const checks = pendingSyncData.checks;

  // formDataをlocalStorageに保存
  saveFormData(fd);

  // checksを変換してlocalStorageに保存
  const checkState = {};
  Object.keys(checks).forEach(function(key) {
    checkState[key] = { done: checks[key].d, assignee: checks[key].a || '', memo: checks[key].m || '' };
  });
  localStorage.setItem('hatsumamanavi_checks', JSON.stringify(checkState));

  // モーダルを閉じる
  document.getElementById('syncModal').classList.remove('open');

  // 結果を表示
  renderResults(fd);
  showToast('データを反映しました');

  pendingSyncData = null;
}

function cancelSync() {
  pendingSyncData = null;
  document.getElementById('syncModal').classList.remove('open');
}

function shareSyncCode() {
  var code = generateSyncCode();
  if (!code) {
    showToast('共有データの生成に失敗しました');
    return;
  }

  // Web Share APIが使える場合（スマホ）
  if (navigator.share) {
    navigator.share({
      title: 'はつママナビ - 同期コード',
      text: '【はつママナビ同期コード】\n以下のコードをはつママナビの「パートナーのコードを読み込む」に貼り付けてください。\n\n' + code
    }).catch(function() {});
    return;
  }

  // クリップボードにコピー
  copyToClipboard(code, '同期コードをコピーしました。LINEやメールでパートナーに送ってください。');
}

function copyToClipboard(text, successMsg) {
  if (navigator.clipboard) {
    navigator.clipboard.writeText(text).then(function() {
      showToast(successMsg);
    }).catch(function() {
      fallbackCopy(text, successMsg);
    });
  } else {
    fallbackCopy(text, successMsg);
  }
}

function fallbackCopy(text, successMsg) {
  var textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand('copy');
  document.body.removeChild(textarea);
  showToast(successMsg);
}

function showImportModal() {
  document.getElementById('importCodeInput').value = '';
  document.getElementById('importError').style.display = 'none';
  document.getElementById('importModal').classList.add('open');
}

function closeImportModal() {
  document.getElementById('importModal').classList.remove('open');
}

function importSyncCode() {
  var input = document.getElementById('importCodeInput');
  var code = input.value.trim();
  var errorEl = document.getElementById('importError');

  if (!code) {
    errorEl.textContent = '同期コードを貼り付けてください';
    errorEl.style.display = 'block';
    return;
  }

  var syncData = parseSyncCode(code);
  if (!syncData) {
    errorEl.textContent = '無効な同期コードです。正しいコードを貼り付けてください。';
    errorEl.style.display = 'block';
    return;
  }

  // インポートモーダルを閉じて確認モーダルを表示
  closeImportModal();
  showSyncConfirmModal(syncData);
}

function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.add('visible');
  setTimeout(function() {
    toast.classList.remove('visible');
  }, 3000);
}

// ========== 初期化 ==========
document.addEventListener('DOMContentLoaded', function() {
  const dueDateInput = document.getElementById('dueDate');

  // textarea auto-resize
  const chatInput = document.getElementById('chatInput');
  if (chatInput) {
    chatInput.addEventListener('input', function() {
      this.style.height = 'auto';
      this.style.height = Math.min(this.scrollHeight, 100) + 'px';
    });
  }

  // 保存データがあれば自動的に結果を表示
  const savedData = loadFormData();
  if (savedData) {
    renderResults(savedData);
    return;
  }

  // 保存データがなければデフォルトの予定日を設定
  if (dueDateInput && !dueDateInput.value) {
    const d = new Date();
    d.setMonth(d.getMonth() + 6);
    dueDateInput.value = d.toISOString().split('T')[0];
  }
});
