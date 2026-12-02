/**
 * How-to-play tutorials, one short step list per game.
 *
 * Shown automatically the first time a game is opened, and again from the "?"
 * button in every game's header. Keep it concise: 3-4 steps per game, a title of
 * a few words and a body of one or two short sentences (about 25 words max).
 * Step 1 is always the goal; the next steps are the controls, as they actually
 * work in that game's screen; an optional last step covers options or a tip.
 */
import type { Ionicons } from '@expo/vector-icons';
import type { AnyGameId } from '../games/registry';

export interface TutorialStep {
  icon: keyof typeof Ionicons.glyphMap;
  titleEn: string;
  titleAr: string;
  bodyEn: string;
  bodyAr: string;
}

export const TUTORIALS: Record<AnyGameId, TutorialStep[]> = {
  /* ------------------------------- Classics ------------------------------- */

  solitaire: [
    {
      icon: 'trophy-outline',
      titleEn: 'Build the four suits',
      titleAr: 'رتّب الأنواع الأربعة',
      bodyEn: 'Move all 52 cards to the four foundation piles, each built in one suit from Ace up to King.',
      bodyAr: 'انقل الأوراق الـ52 كلها إلى أكوام المؤسسة الأربع، وكل كومة من نوع واحد تبدأ بالآس وتنتهي بالملك.',
    },
    {
      icon: 'swap-vertical',
      titleEn: 'Stack the columns',
      titleAr: 'رتّب الأعمدة',
      bodyEn: 'In the columns, place each card on one rank higher of the other colour. Only a King can fill an empty column.',
      bodyAr: 'في الأعمدة ضع كل ورقة على ورقة أعلى منها برتبة ومن اللون الآخر. لا يملأ العمود الفارغ إلا الملك.',
    },
    {
      icon: 'hand-left-outline',
      titleEn: 'Drag or tap',
      titleAr: 'اسحب أو اضغط',
      bodyEn: 'Drag a card onto a legal pile, or tap it and then tap a target. Tap a selected card again to auto-place it.',
      bodyAr: 'اسحب الورقة إلى كومة مناسبة، أو اضغطها ثم اضغط الهدف. اضغط الورقة المحددة مرة أخرى لتنتقل تلقائياً.',
    },
    {
      icon: 'options-outline',
      titleEn: 'Stock and tools',
      titleAr: 'الكومة والأدوات',
      bodyEn: 'Tap the stock to turn over cards. Switch between Draw 1 and Draw 3, and use Undo, Hint and Auto Complete.',
      bodyAr: 'اضغط الكومة لقلب الأوراق. بدّل بين سحب 1 وسحب 3، واستعن بالتراجع والتلميح والإكمال التلقائي.',
    },
  ],

  sudoku: [
    {
      icon: 'trophy-outline',
      titleEn: 'Fill the grid',
      titleAr: 'املأ الشبكة',
      bodyEn: 'Fill every row, column and 3×3 box with the digits 1 to 9, using each digit once.',
      bodyAr: 'املأ كل صف وعمود ومربع 3×3 بالأرقام من 1 إلى 9، دون تكرار أي رقم.',
    },
    {
      icon: 'hand-left-outline',
      titleEn: 'Pick a cell, then a number',
      titleAr: 'اختر خانة ثم رقماً',
      bodyEn: 'Tap an empty cell, then a number on the pad. A wrong number counts as a mistake, and 3 mistakes end the puzzle.',
      bodyAr: 'اضغط خانة فارغة ثم رقماً من اللوحة. الرقم الخاطئ يُحسب خطأً، وثلاثة أخطاء تنهي اللغز.',
    },
    {
      icon: 'pencil',
      titleEn: 'Notes, Erase and Undo',
      titleAr: 'ملاحظات ومسح وتراجع',
      bodyEn: 'Turn on Notes to jot small candidate numbers. Erase clears the selected cell, and Undo takes back your last move.',
      bodyAr: 'فعّل الملاحظات لتدوين أرقام مرشّحة صغيرة. يمسح زر المسح الخانة المحددة، ويلغي التراجع آخر حركة.',
    },
    {
      icon: 'options-outline',
      titleEn: 'Choose a difficulty',
      titleAr: 'اختر الصعوبة',
      bodyEn: 'Pick Easy, Medium, Hard or Expert above the grid. Harder puzzles pay more coins.',
      bodyAr: 'اختر سهل أو متوسط أو صعب أو خبير فوق الشبكة. الألغاز الأصعب تمنحك عملات أكثر.',
    },
  ],

  crossword: [
    {
      icon: 'trophy-outline',
      titleEn: 'Solve every word',
      titleAr: 'حلّ كل الكلمات',
      bodyEn: 'Fill the grid with the English words that match the clues, across and down.',
      bodyAr: 'املأ الشبكة بالكلمات الإنجليزية التي تطابق الأدلة، أفقياً وعمودياً.',
    },
    {
      icon: 'hand-left-outline',
      titleEn: 'Pick a word and type',
      titleAr: 'اختر كلمة واكتب',
      bodyEn: 'Tap a cell to select its word, and tap it again to switch between across and down. Type with the on-screen keyboard.',
      bodyAr: 'اضغط خانة لتحديد كلمتها، واضغطها مجدداً للتبديل بين الأفقي والعمودي. اكتب بلوحة المفاتيح على الشاشة.',
    },
    {
      icon: 'checkmark-done-outline',
      titleEn: 'Check and reveal',
      titleAr: 'تحقق واكشف',
      bodyEn: 'Check marks wrong letters in the current word. Letter and Word reveal a random unsolved letter or word, using one hint.',
      bodyAr: 'يحدد زر تحقق الأحرف الخاطئة في الكلمة الحالية. ويكشف زرا كشف حرف وكشف كلمة حرفاً أو كلمة عشوائية مقابل تلميح.',
    },
    {
      icon: 'options-outline',
      titleEn: 'Arrows and sizes',
      titleAr: 'الأسهم والأحجام',
      bodyEn: 'Use the arrows beside the clue to move between words. Pick Mini, Standard or Large for the grid size.',
      bodyAr: 'استخدم السهمين بجانب الدليل للتنقل بين الكلمات. واختر صغيرة أو متوسطة أو كبيرة لحجم الشبكة.',
    },
  ],

  hearts: [
    {
      icon: 'trophy-outline',
      titleEn: 'Take the fewest points',
      titleAr: 'اجمع أقل النقاط',
      bodyEn: 'Each heart is 1 point and the Q♠ is 13. The match ends when someone reaches the target, and the lowest score wins.',
      bodyAr: 'كل ورقة قلوب بنقطة، وQ♠ بـ13 نقطة. تنتهي المباراة حين يبلغ أحدهم الهدف، ويفوز صاحب أقل النقاط.',
    },
    {
      icon: 'swap-horizontal',
      titleEn: 'Pass 3 cards',
      titleAr: 'مرّر 3 أوراق',
      bodyEn: 'A round starts by tapping 3 cards to give away, then Pass 3 Cards. Some rounds have no passing.',
      bodyAr: 'تبدأ الجولة باختيار 3 أوراق تعطيها لغيرك ثم الضغط على تمرير 3 أوراق. بعض الجولات بلا تمرير.',
    },
    {
      icon: 'hand-left-outline',
      titleEn: 'Play each trick',
      titleAr: 'العب كل أكلة',
      bodyEn: 'Follow the led suit if you can. Tap a legal card or drag it to the centre. The 2♣ leads the first trick.',
      bodyAr: 'اتبع النوع المطلوب إن استطعت. اضغط ورقة مسموحة أو اسحبها إلى الوسط. تبدأ الأكلة الأولى بورقة 2♣.',
    },
    {
      icon: 'moon-outline',
      titleEn: 'Shoot the moon',
      titleAr: 'ضربة القمر',
      bodyEn: 'Take every heart and the Q♠ in one round to give 26 points to each rival. Hint suggests a good card.',
      bodyAr: 'اجمع كل القلوب وQ♠ في جولة واحدة لتمنح كل خصم 26 نقطة. ويقترح زر التلميح ورقة مناسبة.',
    },
  ],

  /* ------------------------------ Card games ------------------------------ */

  spider: [
    {
      icon: 'trophy-outline',
      titleEn: 'Build 8 full runs',
      titleAr: 'كوّن 8 مجموعات كاملة',
      bodyEn: 'Build runs from King down to Ace in a single suit. Each finished run leaves the table; clear all 8 to win.',
      bodyAr: 'رتّب مجموعات من الملك نزولاً إلى الآس من نوع واحد. كل مجموعة مكتملة تُزال، وأزل الثماني لتفوز.',
    },
    {
      icon: 'hand-left-outline',
      titleEn: 'Drag or tap',
      titleAr: 'اسحب أو اضغط',
      bodyEn: 'Place a card on one rank higher. Drag it, or tap it and then a column. Tap a selected card again to auto-move it.',
      bodyAr: 'ضع الورقة على ورقة أعلى منها برتبة. اسحبها، أو اضغطها ثم اضغط عموداً. اضغط الورقة المحددة مجدداً لتنتقل تلقائياً.',
    },
    {
      icon: 'albums-outline',
      titleEn: 'Move runs and deal',
      titleAr: 'انقل المجموعات ووزّع',
      bodyEn: 'Same-suit runs move together. Tap Deal or the stock to add a card to every column, once no column is empty.',
      bodyAr: 'المجموعات من نوع واحد تنتقل معاً. اضغط وزّع أو الكومة لإضافة ورقة إلى كل عمود، بشرط ألا يبقى عمود فارغ.',
    },
    {
      icon: 'options-outline',
      titleEn: 'Pick 1, 2 or 4 suits',
      titleAr: 'اختر نوعاً أو نوعين أو 4',
      bodyEn: 'More suits make same-suit runs harder to build. Start with 1 suit to learn the game.',
      bodyAr: 'كلما زادت الأنواع صعب بناء مجموعات من نوع واحد. ابدأ بنوع واحد لتتعلّم اللعبة.',
    },
  ],

  freecell: [
    {
      icon: 'trophy-outline',
      titleEn: 'Send every card home',
      titleAr: 'انقل كل الأوراق إلى المؤسسة',
      bodyEn: 'Move all 52 cards to the four home piles, each built in one suit from Ace up to King.',
      bodyAr: 'انقل الأوراق الـ52 إلى أكوام المؤسسة الأربع، وكل كومة من نوع واحد من الآس حتى الملك.',
    },
    {
      icon: 'swap-vertical',
      titleEn: 'Build down, alternate colours',
      titleAr: 'تنازلياً بألوان متناوبة',
      bodyEn: 'In the columns, place a card on one rank higher of the other colour. Any card can fill an empty column.',
      bodyAr: 'في الأعمدة ضع الورقة على ورقة أعلى منها برتبة ومن اللون الآخر. أي ورقة تملأ العمود الفارغ.',
    },
    {
      icon: 'hand-left-outline',
      titleEn: 'Drag or tap',
      titleAr: 'اسحب أو اضغط',
      bodyEn: 'Drag a card to a pile, or tap it and then a target. Tap a selected card again to auto-move it.',
      bodyAr: 'اسحب الورقة إلى كومة، أو اضغطها ثم اضغط الهدف. اضغط الورقة المحددة مجدداً لتنتقل تلقائياً.',
    },
    {
      icon: 'grid-outline',
      titleEn: 'Use the free cells',
      titleAr: 'استخدم الخلايا الحرة',
      bodyEn: 'Each of the 4 free cells holds one card. Empty cells and columns let you move longer runs, shown as Max run.',
      bodyAr: 'تتسع كل خلية حرة من الأربع لورقة واحدة. الخلايا والأعمدة الفارغة تتيح نقل مجموعات أطول، كما يظهر في أقصى نقل.',
    },
  ],

  pyramid: [
    {
      icon: 'trophy-outline',
      titleEn: 'Clear the pyramid',
      titleAr: 'أزل الهرم',
      bodyEn: 'Remove all 28 pyramid cards. You lose when no pair is left and the stock is used up.',
      bodyAr: 'أزل أوراق الهرم الـ28 كلها. تخسر إذا لم يبقَ زوج مناسب ونفدت الكومة.',
    },
    {
      icon: 'add-circle-outline',
      titleEn: 'Pairs that make 13',
      titleAr: 'أزواج مجموعها 13',
      bodyEn: 'Remove two uncovered cards that add up to 13: A is 1, J is 11, Q is 12. A King is 13 and goes alone.',
      bodyAr: 'أزل ورقتين مكشوفتين مجموعهما 13: الآس 1 وJ يساوي 11 وQ يساوي 12. الملك يساوي 13 ويُزال وحده.',
    },
    {
      icon: 'hand-left-outline',
      titleEn: 'Tap or drag',
      titleAr: 'اضغط أو اسحب',
      bodyEn: 'Tap a card, then its partner, or drag one card onto the other. Tap a King to remove it.',
      bodyAr: 'اضغط ورقة ثم شريكتها، أو اسحب إحداهما فوق الأخرى. اضغط الملك لإزالته.',
    },
    {
      icon: 'layers-outline',
      titleEn: 'Stock and difficulty',
      titleAr: 'الكومة والصعوبة',
      bodyEn: 'Tap the stock to draw a card; you can go through it 3 times. Easy deals are gentler than Classic ones.',
      bodyAr: 'اضغط الكومة لسحب ورقة، ويمكنك المرور عليها 3 مرات. توزيعات سهل أرحم من كلاسيكي.',
    },
  ],

  tripeaks: [
    {
      icon: 'trophy-outline',
      titleEn: 'Clear the three peaks',
      titleAr: 'أزل القمم الثلاث',
      bodyEn: 'Play all 28 peak cards onto the open card. The round ends when the stock is empty and nothing fits.',
      bodyAr: 'العب أوراق القمم الـ28 كلها على الورقة المفتوحة. تنتهي الجولة حين تنفد الكومة ولا تناسب أي ورقة.',
    },
    {
      icon: 'swap-vertical',
      titleEn: 'One up or one down',
      titleAr: 'أعلى أو أقل برتبة',
      bodyEn: 'Play an uncovered card one rank above or below the open card. King and Ace connect both ways.',
      bodyAr: 'العب ورقة مكشوفة أعلى أو أقل برتبة واحدة من الورقة المفتوحة. الملك والآس متصلان.',
    },
    {
      icon: 'hand-left-outline',
      titleEn: 'Tap, drag or draw',
      titleAr: 'اضغط أو اسحب',
      bodyEn: 'Tap a card or drag it onto the open card. When you are stuck, tap the stock for a new open card.',
      bodyAr: 'اضغط الورقة أو اسحبها إلى الورقة المفتوحة. وإن لم تجد حركة فاضغط الكومة لورقة مفتوحة جديدة.',
    },
    {
      icon: 'flash-outline',
      titleEn: 'Build streaks',
      titleAr: 'كوّن سلاسل',
      bodyEn: 'Each card in a row scores more, and drawing breaks the streak. Easy deals are gentler than Classic ones.',
      bodyAr: 'كل ورقة متتالية تمنح نقاطاً أكثر، والسحب يقطع السلسلة. توزيعات سهل أرحم من كلاسيكي.',
    },
  ],

  crazy_eights: [
    {
      icon: 'trophy-outline',
      titleEn: 'Empty your hand first',
      titleAr: 'تخلّص من أوراقك أولاً',
      bodyEn: 'Be the first of the 4 players to play every card in your hand.',
      bodyAr: 'كن أول اللاعبين الأربعة في لعب كل الأوراق التي في يدك.',
    },
    {
      icon: 'hand-left-outline',
      titleEn: 'Match suit or rank',
      titleAr: 'طابق النوع أو الرقم',
      bodyEn: 'Tap a card that matches the top card’s suit or rank, or drag it onto the pile.',
      bodyAr: 'اضغط ورقة تطابق نوع الورقة العليا أو رقمها، أو اسحبها إلى الكومة.',
    },
    {
      icon: 'sparkles-outline',
      titleEn: 'Eights are wild',
      titleAr: 'الثمانيات جوكر',
      bodyEn: 'You can play an 8 on anything. Then choose the suit the next player must follow.',
      bodyAr: 'يمكنك لعب الثمانية على أي ورقة، ثم تختار النوع الذي يجب على التالي اتباعه.',
    },
    {
      icon: 'layers-outline',
      titleEn: 'Draw or pass',
      titleAr: 'اسحب أو مرّر',
      bodyEn: 'No match? Tap the draw pile or drag it to your hand, up to 3 cards. If nothing fits, tap Pass.',
      bodyAr: 'لا تطابق؟ اضغط كومة السحب أو اسحبها إلى يدك، حتى 3 أوراق. وإن لم تناسب أي ورقة فاضغط مرّر.',
    },
  ],

  spades: [
    {
      icon: 'trophy-outline',
      titleEn: 'Win with your partner',
      titleAr: 'فُز مع شريكك',
      bodyEn: 'You and your partner across the table play against two rivals. The first team to the target score wins.',
      bodyAr: 'تلعب أنت وشريكك المقابل ضد خصمين. أول فريق يبلغ النقاط المطلوبة يفوز.',
    },
    {
      icon: 'podium-outline',
      titleEn: 'Bid your tricks',
      titleAr: 'اطلب أكلاتك',
      bodyEn: 'Before play, pick how many tricks you expect to win. Nil (0) scores +100 if you take none, or −100 if you take any.',
      bodyAr: 'قبل اللعب اختر عدد الأكلات التي تتوقع ربحها. الصفر يمنح +100 إن لم تأخذ أي أكلة، و−100 إن أخذت واحدة.',
    },
    {
      icon: 'hand-left-outline',
      titleEn: 'Play your cards',
      titleAr: 'العب أوراقك',
      bodyEn: 'Follow the led suit if you can; spades beat every other suit. Tap a card twice or drag it to the centre.',
      bodyAr: 'اتبع النوع المطلوب إن استطعت، والبستوني يغلب كل الأنواع. اضغط الورقة مرتين أو اسحبها إلى الوسط.',
    },
    {
      icon: 'bulb-outline',
      titleEn: 'How scoring works',
      titleAr: 'طريقة العدّ',
      bodyEn: 'Making your team’s bid scores 10 per trick bid; missing it costs the same. Every 10 extra tricks (bags) cost 100.',
      bodyAr: 'تحقيق طلب فريقك يمنح 10 نقاط لكل أكلة مطلوبة، والفشل يخصم مثلها. كل 10 أكلات زائدة (أكياس) تخصم 100.',
    },
  ],

  gin_rummy: [
    {
      icon: 'trophy-outline',
      titleEn: 'Make melds',
      titleAr: 'كوّن التشكيلات',
      bodyEn: 'Group cards into sets of one rank or runs of one suit in order. First to 100 points wins the match.',
      bodyAr: 'اجمع الأوراق في مجموعات من رقم واحد أو سلاسل متتالية من نوع واحد. أول من يبلغ 100 نقطة يفوز.',
    },
    {
      icon: 'layers-outline',
      titleEn: 'Draw, then discard',
      titleAr: 'اسحب ثم ارمِ',
      bodyEn: 'Tap or drag a card from the stock or discard pile. Then tap a card twice, or drag it onto the pile, to discard.',
      bodyAr: 'خذ ورقة من الكومة أو من المرمى بالضغط أو السحب. ثم اضغط ورقة مرتين أو اسحبها إلى المرمى لترميها.',
    },
    {
      icon: 'hand-left-outline',
      titleEn: 'Knock or Gin',
      titleAr: 'اطرق أو جِن',
      bodyEn: 'Unmatched cards are deadwood. Select your discard, then tap Knock if your deadwood is 10 or less. Zero deadwood is Gin.',
      bodyAr: 'الأوراق غير المتطابقة أوراق حرة. اختر ورقة الرمي ثم اضغط اطرق إذا كانت الأوراق الحرة 10 أو أقل. وصفر يعني جِن.',
    },
    {
      icon: 'swap-vertical',
      titleEn: 'Sort and beware',
      titleAr: 'رتّب واحذر',
      bodyEn: 'Sort By rank or By suit, or drag cards sideways to reorder. If the AI has less deadwood than your knock, it undercuts you.',
      bodyAr: 'رتّب حسب الرقم أو حسب النوع، أو اسحب الأوراق جانباً. وإن كانت أوراق الخصم الحرة أقل عند طرقك فهي ضربة مضادة.',
    },
  ],

  /* -------------------------------- Puzzles ------------------------------- */

  minesweeper: [
    {
      icon: 'trophy-outline',
      titleEn: 'Clear the field',
      titleAr: 'نظّف الحقل',
      bodyEn: 'Reveal every safe cell without touching a mine. Your first tap is always safe.',
      bodyAr: 'اكشف كل الخانات الآمنة دون أن تلمس لغماً. لمستك الأولى آمنة دائماً.',
    },
    {
      icon: 'hand-left-outline',
      titleEn: 'Reveal and flag',
      titleAr: 'اكشف وضع علماً',
      bodyEn: 'Numbers show how many mines touch a cell. Switch between Reveal and Flag, or long-press for the other action.',
      bodyAr: 'تبيّن الأرقام عدد الألغام المجاورة للخانة. بدّل بين كشف وعلم، أو اضغط مطولاً للإجراء الآخر.',
    },
    {
      icon: 'flag-outline',
      titleEn: 'Clear around numbers',
      titleAr: 'اكشف حول الأرقام',
      bodyEn: 'When a number has all its mines flagged, tap it to open every other cell around it at once.',
      bodyAr: 'حين تضع أعلاماً على كل ألغام رقم ما، المسه لتكشف بقية الخانات حوله دفعة واحدة.',
    },
    {
      icon: 'options-outline',
      titleEn: 'Pick a board',
      titleAr: 'اختر اللوحة',
      bodyEn: 'Easy, Medium and Hard give bigger boards with more mines.',
      bodyAr: 'سهل ومتوسط وصعب تعني لوحات أكبر بألغام أكثر.',
    },
  ],

  nonogram: [
    {
      icon: 'trophy-outline',
      titleEn: 'Reveal the picture',
      titleAr: 'اكشف الصورة',
      bodyEn: 'Fill the right cells to reveal a hidden picture. The numbers by each row and column list its blocks of filled cells, in order.',
      bodyAr: 'املأ الخانات الصحيحة لتظهر صورة مخفية. الأرقام بجانب كل صف وعمود تبيّن كتل الخانات المملوءة فيه بالترتيب.',
    },
    {
      icon: 'hand-left-outline',
      titleEn: 'Fill and cross',
      titleAr: 'تعبئة وعلامة X',
      bodyEn: 'Tap a cell to fill it. Switch to Cross to mark cells that stay empty; a long-press does the other action.',
      bodyAr: 'اضغط خانة لتعبئتها. بدّل إلى علامة X لتحديد الخانات الفارغة، والضغط المطوّل ينفّذ الإجراء الآخر.',
    },
    {
      icon: 'bulb-outline',
      titleEn: 'Read the clues',
      titleAr: 'اقرأ الأرقام',
      bodyEn: 'A clue of 3 1 means three filled cells, at least one gap, then one more. Start with the biggest numbers.',
      bodyAr: 'الرقمان 3 1 يعنيان ثلاث خانات مملوءة، ثم فراغاً واحداً على الأقل، ثم خانة أخرى. ابدأ بالأرقام الكبيرة.',
    },
    {
      icon: 'options-outline',
      titleEn: 'Pick a size',
      titleAr: 'اختر الحجم',
      bodyEn: 'Choose 5×5 for a quick picture, or 10×10 and 15×15 for bigger ones.',
      bodyAr: 'اختر 5×5 لصورة سريعة، أو 10×10 و15×15 لصور أكبر.',
    },
  ],

  killer_sudoku: [
    {
      icon: 'trophy-outline',
      titleEn: 'Fill the grid',
      titleAr: 'املأ الشبكة',
      bodyEn: 'Place 1 to 9 once in every row, column and 3×3 box, as in Sudoku.',
      bodyAr: 'ضع الأرقام من 1 إلى 9 مرة واحدة في كل صف وعمود ومربع 3×3، كما في السودوكو.',
    },
    {
      icon: 'grid-outline',
      titleEn: 'Add up the cages',
      titleAr: 'اجمع الأقفاص',
      bodyEn: 'The digits in each cage add up to its small number, and no digit repeats inside a cage.',
      bodyAr: 'مجموع أرقام كل قفص يساوي الرقم الصغير المكتوب فيه، ولا يتكرر رقم داخل القفص.',
    },
    {
      icon: 'pencil',
      titleEn: 'Enter numbers',
      titleAr: 'أدخل الأرقام',
      bodyEn: 'Tap a cell, then a number. Notes jots small candidates, and Erase clears the cell. There is no mistake limit.',
      bodyAr: 'اضغط خانة ثم رقماً. تتيح الملاحظات تدوين أرقام مرشّحة، ويمسح زر المسح الخانة. لا يوجد حد للأخطاء.',
    },
    {
      icon: 'options-outline',
      titleEn: 'Easy or Hard',
      titleAr: 'سهل أو صعب',
      bodyEn: 'Easy starts with some numbers filled in. Hard starts with few or none, so the cage sums do the work.',
      bodyAr: 'يبدأ المستوى السهل ببعض الأرقام المملوءة، أما الصعب فبأرقام قليلة أو بلا أرقام، فتعتمد على مجاميع الأقفاص.',
    },
  ],

  math_cages: [
    {
      icon: 'trophy-outline',
      titleEn: 'Fill the grid',
      titleAr: 'املأ الشبكة',
      bodyEn: 'Place each number from 1 up to the grid size once in every row and every column.',
      bodyAr: 'ضع كل رقم من 1 حتى حجم الشبكة مرة واحدة في كل صف وكل عمود.',
    },
    {
      icon: 'calculator-outline',
      titleEn: 'Solve the cages',
      titleAr: 'حلّ الأقفاص',
      bodyEn: 'Each cage shows a target and an operation (+, −, ×, ÷). Its numbers must combine to make the target.',
      bodyAr: 'يعرض كل قفص ناتجاً وعملية (+ أو − أو × أو ÷). يجب أن تعطي أرقامه هذا الناتج.',
    },
    {
      icon: 'pencil',
      titleEn: 'Enter numbers',
      titleAr: 'أدخل الأرقام',
      bodyEn: 'Tap a cell, then a number. Notes jots small candidates, and Erase clears the cell.',
      bodyAr: 'اضغط خانة ثم رقماً. تتيح الملاحظات تدوين أرقام مرشّحة، ويمسح زر المسح الخانة.',
    },
    {
      icon: 'options-outline',
      titleEn: 'Pick a size',
      titleAr: 'اختر الحجم',
      bodyEn: 'Choose 4×4, 5×5 or 6×6. A one-cell cage gives you its number for free.',
      bodyAr: 'اختر 4×4 أو 5×5 أو 6×6. القفص ذو الخانة الواحدة يعطيك رقمه مباشرة.',
    },
  ],

  merge_tiles: [
    {
      icon: 'trophy-outline',
      titleEn: 'Reach 2048',
      titleAr: 'ابلغ 2048',
      bodyEn: 'Merge matching tiles until you build a 2048 tile. The game ends when the board is full and nothing can merge.',
      bodyAr: 'ادمج المربعات المتطابقة حتى تصنع مربع 2048. تنتهي اللعبة حين تمتلئ اللوحة ولا يمكن دمج شيء.',
    },
    {
      icon: 'move-outline',
      titleEn: 'Swipe to slide',
      titleAr: 'اسحب لتحريك المربعات',
      bodyEn: 'Swipe up, down, left or right, or use the arrow buttons. Every tile slides that way and a new tile appears.',
      bodyAr: 'اسحب للأعلى أو الأسفل أو اليمين أو اليسار، أو استخدم أزرار الأسهم. تنزلق كل المربعات ويظهر مربع جديد.',
    },
    {
      icon: 'git-merge-outline',
      titleEn: 'Merge to score',
      titleAr: 'ادمج لتجمع النقاط',
      bodyEn: 'Two equal tiles that meet join into one with double the value, and that value is added to your score.',
      bodyAr: 'إذا التقى مربعان متساويان اندمجا في مربع بضعف القيمة، وتُضاف قيمته إلى نقاطك.',
    },
    {
      icon: 'bulb-outline',
      titleEn: 'Corner tip',
      titleAr: 'نصيحة الزاوية',
      bodyEn: 'Keep your biggest tile in one corner and build the others toward it.',
      bodyAr: 'أبقِ أكبر مربع في إحدى الزوايا وابنِ بقية المربعات باتجاهه.',
    },
  ],

  light_switch: [
    {
      icon: 'trophy-outline',
      titleEn: 'Turn off every light',
      titleAr: 'أطفئ كل الأضواء',
      bodyEn: 'Switch off all the lights to win. Try to match the par, the fewest taps that can solve the board.',
      bodyAr: 'أطفئ كل الأضواء لتفوز. حاول أن تبلغ المعدل، وهو أقل عدد من اللمسات يحلّ اللوحة.',
    },
    {
      icon: 'hand-left-outline',
      titleEn: 'Tap to flip',
      titleAr: 'المس لتقلب',
      bodyEn: 'Tapping a light flips it and its four neighbours above, below, left and right.',
      bodyAr: 'لمس ضوء يقلبه مع جيرانه الأربعة: فوقه وتحته ويمينه ويساره.',
    },
    {
      icon: 'bulb-outline',
      titleEn: 'Sizes and a tip',
      titleAr: 'الأحجام ونصيحة',
      bodyEn: 'Choose 4×4, 5×5 or 6×6. Tapping the same light twice cancels out, so no light ever needs more than one tap.',
      bodyAr: 'اختر 4×4 أو 5×5 أو 6×6. لمس الضوء نفسه مرتين يلغي أثره، فلا يحتاج أي ضوء أكثر من لمسة.',
    },
  ],

  pipe_link: [
    {
      icon: 'trophy-outline',
      titleEn: 'Link every colour',
      titleAr: 'صِل كل الألوان',
      bodyEn: 'Connect each pair of matching dots with a pipe, and fill every cell of the grid.',
      bodyAr: 'صِل كل نقطتين من اللون نفسه بأنبوب، واملأ كل خانات الشبكة.',
    },
    {
      icon: 'hand-left-outline',
      titleEn: 'Drag to draw',
      titleAr: 'اسحب لترسم',
      bodyEn: 'Press a dot and drag through the cells to lay its pipe. Pipes cannot cross; drawing over one cuts it.',
      bodyAr: 'اضغط نقطة واسحب عبر الخانات لتمد أنبوبها. لا تتقاطع الأنابيب، والرسم فوق أنبوب يقطعه.',
    },
    {
      icon: 'git-branch-outline',
      titleEn: 'Fix a pipe',
      titleAr: 'عدّل أنبوباً',
      bodyEn: 'Press any point on a pipe to redraw from there, or start again from one of its dots.',
      bodyAr: 'اضغط أي نقطة على الأنبوب لتعيد الرسم منها، أو ابدأ من جديد من إحدى نقطتيه.',
    },
    {
      icon: 'options-outline',
      titleEn: 'Pick a grid',
      titleAr: 'اختر الشبكة',
      bodyEn: 'Choose a 5×5, 6×6 or 7×7 grid.',
      bodyAr: 'اختر شبكة 5×5 أو 6×6 أو 7×7.',
    },
  ],

  /* ------------------------------ Word games ------------------------------ */

  word_search: [
    {
      icon: 'trophy-outline',
      titleEn: 'Find every word',
      titleAr: 'اعثر على كل الكلمات',
      bodyEn: 'Find all the hidden English words from the theme. The list shows which ones are left.',
      bodyAr: 'اعثر على كل الكلمات الإنجليزية المخفية من الموضوع. تبيّن القائمة الكلمات المتبقية.',
    },
    {
      icon: 'hand-left-outline',
      titleEn: 'Drag across letters',
      titleAr: 'اسحب عبر الأحرف',
      bodyEn: 'Drag in a straight line from a word’s first letter to its last. Found words stay highlighted.',
      bodyAr: 'اسحب بخط مستقيم من أول حرف في الكلمة إلى آخر حرف. تبقى الكلمات المكتشفة مظللة.',
    },
    {
      icon: 'options-outline',
      titleEn: 'Pick a difficulty',
      titleAr: 'اختر الصعوبة',
      bodyEn: 'Easy runs words right and down, Normal adds diagonals, and Hard hides them in all 8 directions, backwards too.',
      bodyAr: 'في سهل تسير الكلمات يميناً وللأسفل، ويضيف عادي الأقطار، ويخفيها صعب في الاتجاهات الثمانية حتى المعكوسة.',
    },
  ],

  word_wheel: [
    {
      icon: 'trophy-outline',
      titleEn: 'Find all the words',
      titleAr: 'اعثر على كل الكلمات',
      bodyEn: 'Make every English word of 3 or more letters from the wheel’s letters. Fill all the slots to win.',
      bodyAr: 'كوّن كل الكلمات الإنجليزية من 3 أحرف أو أكثر من أحرف العجلة. املأ كل الخانات لتفوز.',
    },
    {
      icon: 'hand-left-outline',
      titleEn: 'Tap or swipe letters',
      titleAr: 'المس الأحرف أو اسحب عليها',
      bodyEn: 'Tap letters in order, or swipe across them and lift to submit. Tap the last letter again to remove it.',
      bodyAr: 'المس الأحرف بالترتيب، أو اسحب عليها وارفع إصبعك للإدخال. المس آخر حرف مجدداً لحذفه.',
    },
    {
      icon: 'shuffle-outline',
      titleEn: 'Enter, Clear, Shuffle',
      titleAr: 'إدخال ومسح وخلط',
      bodyEn: 'Enter, or the centre of the wheel, submits your word. Clear starts over, and Shuffle mixes the letters.',
      bodyAr: 'زر إدخال أو منتصف العجلة يرسل كلمتك. زر مسح يبدأ من جديد، وزر خلط يبدّل أماكن الأحرف.',
    },
    {
      icon: 'options-outline',
      titleEn: '6 or 7 letters',
      titleAr: '6 أو 7 أحرف',
      bodyEn: 'Pick a 6- or 7-letter wheel. One of the words uses every letter.',
      bodyAr: 'اختر عجلة من 6 أو 7 أحرف. إحدى الكلمات تستخدم كل الأحرف.',
    },
  ],

  word_balloons: [
    {
      icon: 'trophy-outline',
      titleEn: 'Guess the word',
      titleAr: 'خمّن الكلمة',
      bodyEn: 'Guess the hidden English word before all 6 balloons pop. The category is your clue.',
      bodyAr: 'خمّن الكلمة الإنجليزية المخفية قبل أن تنفجر البالونات الست. الفئة هي دليلك.',
    },
    {
      icon: 'keypad-outline',
      titleEn: 'Tap letters',
      titleAr: 'المس الأحرف',
      bodyEn: 'Tap letters on the keyboard. Right letters fill in the word; each wrong one pops a balloon.',
      bodyAr: 'المس الأحرف في لوحة المفاتيح. الأحرف الصحيحة تظهر في الكلمة، وكل حرف خاطئ يفجّر بالوناً.',
    },
    {
      icon: 'options-outline',
      titleEn: 'Length and streaks',
      titleAr: 'الطول والسلسلة',
      bodyEn: 'Choose Short, Medium or Long words. Win rounds in a row to grow your streak.',
      bodyAr: 'اختر كلمات قصيرة أو متوسطة أو طويلة. فُز بجولات متتالية لتطيل سلسلتك.',
    },
  ],

  /* ------------------------------ Board games ----------------------------- */

  mahjong: [
    {
      icon: 'trophy-outline',
      titleEn: 'Clear the board',
      titleAr: 'أزل كل البلاط',
      bodyEn: 'Remove every tile in matching pairs. The round is lost if no free pair is left.',
      bodyAr: 'أزل كل البلاط في أزواج متطابقة. تخسر الجولة إذا لم يبقَ زوج حر.',
    },
    {
      icon: 'hand-left-outline',
      titleEn: 'Tap two free tiles',
      titleAr: 'المس قطعتين حرّتين',
      bodyEn: 'Tap two matching free tiles to remove them. A tile is free when nothing covers it and its left or right side is open.',
      bodyAr: 'المس قطعتين متطابقتين حرّتين لإزالتهما. تكون القطعة حرة إذا لم يغطّها شيء وكان جانبها الأيمن أو الأيسر مفتوحاً.',
    },
    {
      icon: 'bulb-outline',
      titleEn: 'Flowers and seasons',
      titleAr: 'الزهور والفصول',
      bodyEn: 'Any flower matches any flower, and any season matches any season. Clear tall stacks early.',
      bodyAr: 'أي زهرة تطابق أي زهرة، وأي فصل يطابق أي فصل. ابدأ بإزالة الأكوام العالية.',
    },
    {
      icon: 'options-outline',
      titleEn: 'Pick a layout',
      titleAr: 'اختر الشكل',
      bodyEn: 'Quick 72 is a short board and Full 144 is the classic layout. Quick pairs in a row build a combo.',
      bodyAr: 'سريعة 72 لوحة قصيرة، وكاملة 144 هي الشكل الكلاسيكي. الأزواج السريعة المتتالية تصنع سلسلة.',
    },
  ],

  checkers: [
    {
      icon: 'trophy-outline',
      titleEn: 'Capture or block',
      titleAr: 'الأسر أو الحصار',
      bodyEn: 'Win by capturing all the AI’s pieces or leaving it no moves. 40 moves each without a capture is a draw.',
      bodyAr: 'تفوز بأسر كل قطع الكمبيوتر أو بمنعه من الحركة. 40 نقلة لكل لاعب دون أسر تعني التعادل.',
    },
    {
      icon: 'hand-left-outline',
      titleEn: 'Tap to move',
      titleAr: 'المس لتتحرك',
      bodyEn: 'Tap one of your pieces, then a highlighted square. Pieces move diagonally forward on the dark squares.',
      bodyAr: 'المس إحدى قطعك ثم مربعاً مضيئاً. تتحرك القطع قطرياً إلى الأمام على المربعات الداكنة.',
    },
    {
      icon: 'flash-outline',
      titleEn: 'Captures are mandatory',
      titleAr: 'الأسر إجباري',
      bodyEn: 'Jump over an enemy piece to capture it. If you can capture, you must, and a multi-jump is made in one move.',
      bodyAr: 'اقفز فوق قطعة الخصم لتأسرها. إذا أمكنك الأسر فهو إجباري، والقفزة المتعددة تتم في نقلة واحدة.',
    },
    {
      icon: 'ribbon-outline',
      titleEn: 'Crown a king',
      titleAr: 'توّج ملكاً',
      bodyEn: 'Reach the far row to make a king, which moves forward and backward. Pick Easy, Medium or Hard.',
      bodyAr: 'ابلغ الصف الأخير لتحصل على ملك يتحرك للأمام والخلف. واختر سهل أو متوسط أو صعب.',
    },
  ],

  reversi: [
    {
      icon: 'trophy-outline',
      titleEn: 'Own the most discs',
      titleAr: 'امتلك أكثر الأقراص',
      bodyEn: 'The game ends when neither side can move. Whoever has more discs on the board wins.',
      bodyAr: 'تنتهي اللعبة حين لا يستطيع أي طرف اللعب. ويفوز صاحب الأقراص الأكثر على اللوحة.',
    },
    {
      icon: 'hand-left-outline',
      titleEn: 'Place and flip',
      titleAr: 'ضع واقلب',
      bodyEn: 'Tap a square with a dot to place a disc. Every line of AI discs trapped between it and yours flips to you.',
      bodyAr: 'المس مربعاً عليه نقطة لتضع قرصاً. كل صف من أقراص الكمبيوتر محصور بينه وبين أقراصك ينقلب لصالحك.',
    },
    {
      icon: 'bulb-outline',
      titleEn: 'Passing and corners',
      titleAr: 'التمرير والزوايا',
      bodyEn: 'With no legal move, your turn passes automatically. Corners can never be flipped back. Pick Easy, Medium or Hard.',
      bodyAr: 'إذا لم تجد نقلة يمر دورك تلقائياً. أقراص الزوايا لا تنقلب أبداً. واختر سهل أو متوسط أو صعب.',
    },
  ],

  dominoes: [
    {
      icon: 'trophy-outline',
      titleEn: 'First to 100',
      titleAr: 'الأول إلى 100',
      bodyEn: 'Play out all your tiles first. The round winner scores the pips left in rivals’ hands; first to 100 wins.',
      bodyAr: 'تخلّص من كل قطعك أولاً. يكسب الفائز بالجولة نقاط القطع الباقية مع خصومه، والأول إلى 100 يفوز.',
    },
    {
      icon: 'hand-left-outline',
      titleEn: 'Match the ends',
      titleAr: 'طابق الأطراف',
      bodyEn: 'Tap a tile whose number matches an open end of the line. If it fits both ends, choose Left or Right.',
      bodyAr: 'المس قطعة يطابق رقمها أحد طرفي الخط. وإن ناسبت الطرفين فاختر اليسار أو اليمين.',
    },
    {
      icon: 'play-skip-forward-outline',
      titleEn: 'Passing and blocks',
      titleAr: 'التمرير والإغلاق',
      bodyEn: 'There is no drawing: with no tile that fits, you pass automatically. If everyone is stuck, the fewest pips wins.',
      bodyAr: 'لا يوجد سحب: إذا لم تناسبك أي قطعة يمر دورك تلقائياً. وإن توقف الجميع يفوز صاحب أقل النقاط.',
    },
    {
      icon: 'options-outline',
      titleEn: 'Opponents and level',
      titleAr: 'الخصوم والمستوى',
      bodyEn: 'Play against 1 AI or 3 AI, on Easy, Medium or Hard.',
      bodyAr: 'العب ضد خصم واحد أو 3 خصوم، بمستوى سهل أو متوسط أو صعب.',
    },
  ],
};
