import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArcadeButton,
  ArcadeResult,
  ArcadeShell,
  HudChip,
  useGameTimer,
} from '../../components/ArcadeShell';
import { formatTime } from '../../components/GameHeader';
import {
  CardData,
  isRedSuit,
  PlayingCard,
  rankLabel,
  SUIT_SYMBOLS,
} from '../../components/PlayingCard';
import { usePlayer } from '../../context/PlayerContext';
import type { ArcadeSkin } from '../../data/extraSkins';
import { useArcadeSkin } from '../../hooks/useArcadeSkin';
import { useLocalText } from '../../hooks/useLocalText';
import { RADIUS, SHADOWS } from '../../theme';
import {
  aiDiscard,
  aiDraw,
  bestArrangement,
  canKnockWith,
  createGinMatch,
  deadwoodAfterDiscard,
  discardCard,
  drawFromDiscard,
  drawFromStock,
  GinState,
  knock,
  Meld,
  nextHand,
  sortCards,
} from './engine';
import { SlideCard } from './SlideCard';

type LFn = (en: string, ar: string) => string;
type SortBy = 'rank' | 'suit';

export default function GinRummyScreen() {
  const skin = useArcadeSkin('gin_rummy');
  const L = useLocalText();
  const { triggerHaptic } = usePlayer();
  const [game, setGame] = useState<GinState>(() => createGinMatch(100));
  const [selected, setSelected] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortBy>('rank');
  const [roundKey, setRoundKey] = useState(0);
  const [result, setResult] = useState<ArcadeResult | null>(null);
  const seconds = useGameTimer(result === null, roundKey);
  const secondsRef = useRef(0);
  useEffect(() => {
    secondsRef.current = seconds;
  }, [seconds]);

  const newGame = () => {
    setGame(createGinMatch(100));
    setSelected(null);
    setResult(null);
    setRoundKey((k) => k + 1);
  };

  // AI turn and end of match on timers
  useEffect(() => {
    if (result) return;
    if (game.current === 1 && game.phase === 'draw') {
      const id = setTimeout(() => setGame(aiDraw(game)), 750);
      return () => clearTimeout(id);
    }
    if (game.current === 1 && game.phase === 'discard') {
      const id = setTimeout(() => setGame(aiDiscard(game)), 800);
      return () => clearTimeout(id);
    }
    if (game.phase === 'match_end') {
      const id = setTimeout(() => {
        const won = game.scores[0] > game.scores[1];
        setResult({
          outcome: won ? 'win' : 'loss',
          title: won ? L('Match won!', 'فزت بالمباراة!') : L('Match lost', 'خسرت المباراة'),
          subtitle: L(`First to ${game.target}`, `الأول إلى ${game.target}`),
          timeSec: secondsRef.current,
          score: game.scores[0],
          stats: [
            { label: L('You', 'أنت'), value: String(game.scores[0]) },
            { label: L('Opponent', 'الخصم'), value: String(game.scores[1]) },
            { label: L('Hands', 'الأيدي'), value: String(game.hand) },
          ],
        });
      }, 2200);
      return () => clearTimeout(id);
    }
  }, [game, result, L]);

  const myDiscardTurn = game.phase === 'discard' && game.current === 0;
  const selectedId = myDiscardTurn ? selected : null;
  const { knockLegal, knockIsGin } = useMemo(() => {
    if (selectedId === null || !canKnockWith(game, selectedId)) {
      return { knockLegal: false, knockIsGin: false };
    }
    return { knockLegal: true, knockIsGin: deadwoodAfterDiscard(game.hands[0], selectedId) === 0 };
  }, [game, selectedId]);

  const onStock = useCallback(() => {
    triggerHaptic('light');
    setGame((g) => drawFromStock(g, 0));
  }, [triggerHaptic]);

  const onDiscardPile = useCallback(() => {
    triggerHaptic('light');
    setGame((g) => drawFromDiscard(g, 0));
  }, [triggerHaptic]);

  const onCard = useCallback(
    (id: string) => {
      if (game.phase !== 'discard' || game.current !== 0) return;
      if (id === game.takenFromDiscard) {
        triggerHaptic('error');
        return;
      }
      if (selected === id) {
        triggerHaptic('medium');
        setSelected(null);
        setGame(discardCard(game, 0, id));
      } else {
        triggerHaptic('light');
        setSelected(id);
      }
    },
    [game, selected, triggerHaptic]
  );

  const onKnock = () => {
    if (!selectedId || !knockLegal) return;
    triggerHaptic('success');
    setSelected(null);
    setGame(knock(game, 0, selectedId));
  };

  const onNextHand = useCallback(() => {
    triggerHaptic('light');
    setSelected(null);
    setGame((g) => nextHand(g));
  }, [triggerHaptic]);

  return (
    <ArcadeShell
      game="gin_rummy"
      roundKey={roundKey}
      onNewGame={newGame}
      result={result}
      hud={
        <>
          <HudChip skin={skin} icon="time-outline" value={formatTime(seconds)} />
          <HudChip skin={skin} icon="person" label={L('You', 'أنت')} value={game.scores[0]} highlight />
          <HudChip skin={skin} icon="hardware-chip-outline" label={L('AI', 'الخصم')} value={game.scores[1]} />
          <HudChip skin={skin} icon="flag-outline" value={`${L('To', 'إلى')} ${game.target}`} />
        </>
      }
      controls={
        <View style={styles.controls}>
          <ArcadeButton
            skin={skin}
            label={knockIsGin ? L('Gin!', 'جِن!') : L('Knock', 'اطرق')}
            icon="hand-left-outline"
            disabled={!knockLegal}
            onPress={onKnock}
          />
          <View style={styles.controlRow}>
            <ArcadeButton
              skin={skin}
              label={L('By rank', 'حسب الرقم')}
              icon="swap-vertical"
              variant="secondary"
              active={sortBy === 'rank'}
              onPress={() => setSortBy('rank')}
            />
            <ArcadeButton
              skin={skin}
              label={L('By suit', 'حسب النوع')}
              icon="albums-outline"
              variant="secondary"
              active={sortBy === 'suit'}
              onPress={() => setSortBy('suit')}
            />
          </View>
        </View>
      }
    >
      {({ width, height, celebrate }) => (
        <GinBoard
          game={game}
          selected={selectedId}
          sortBy={sortBy}
          width={width}
          height={height}
          skin={skin}
          L={L}
          celebrate={celebrate}
          onStock={onStock}
          onDiscardPile={onDiscardPile}
          onCard={onCard}
          onNextHand={onNextHand}
        />
      )}
    </ArcadeShell>
  );
}

/* ---------------------------------- Board ---------------------------------- */

interface BoardProps {
  game: GinState;
  selected: string | null;
  sortBy: SortBy;
  width: number;
  height: number;
  skin: ArcadeSkin;
  L: LFn;
  celebrate: (label: string, color?: string) => void;
  onStock: () => void;
  onDiscardPile: () => void;
  onCard: (id: string) => void;
  onNextHand: () => void;
}

function orderMelds(melds: Meld[], by: SortBy): CardData[][] {
  // Runs come out in rank order, sets in suit order
  const groups = melds.map((m) => sortCards(m.cards, 'suit'));
  const SUIT_RANK = { spades: 0, hearts: 1, clubs: 2, diamonds: 3 } as const;
  return groups.sort((a, b) => {
    if (by === 'suit' && a[0].suit !== b[0].suit) return SUIT_RANK[a[0].suit] - SUIT_RANK[b[0].suit];
    return a[0].rank - b[0].rank;
  });
}

const GinBoard = React.memo(function GinBoard({
  game,
  selected,
  sortBy,
  width,
  height,
  skin,
  L,
  celebrate,
  onStock,
  onDiscardPile,
  onCard,
  onNextHand,
}: BoardProps) {
  const hand = game.hands[0];
  const arrangement = useMemo(() => bestArrangement(hand), [hand]);

  const summary = game.summary;
  useEffect(() => {
    if (!summary || summary.winner !== 0) return;
    if (summary.gin) celebrate(L('Gin!', 'جِن!'));
    else if (summary.undercut) celebrate(L('Undercut!', 'ضربة مضادة!'));
    else celebrate(L('Hand won', 'ربحت اليد'));
  }, [summary, celebrate, L]);

  /* ------------------------------ Geometry ------------------------------ */
  const oppW = Math.max(22, Math.min(46, Math.floor((height * 0.15) / 1.42)));
  const oppH = Math.round(oppW * 1.42);
  const cardW = Math.max(32, Math.min(72, Math.floor(width / 5.6), Math.floor((height * 0.27) / 1.42)));
  const cardH = Math.round(cardW * 1.42);
  const handY = height - cardH - 2;
  const infoH = 26;
  const infoY = handY - infoH - 14;
  const midTop = oppH + 10;
  const midH = Math.max(30, infoY - 6 - midTop);
  const pw = Math.max(28, Math.min(cardW, Math.floor(midH / 1.42)));
  const ph = Math.round(pw * 1.42);
  const cx = width / 2;
  const pileY = midTop + (midH - ph) / 2;
  const stockX = cx - pw - 12;
  const discardX = cx + 12;

  const deal = `${game.hand}`;
  const cards: React.ReactNode[] = [];

  // My hand, melds grouped first
  const groups = useMemo(() => {
    const melded = orderMelds(arrangement.melds, sortBy).map((cards) => ({ meld: true, cards }));
    const dead = sortCards(arrangement.deadwood, sortBy);
    return dead.length ? [...melded, { meld: false, cards: dead }] : melded;
  }, [arrangement, sortBy]);

  const n = hand.length;
  const groupGap = Math.max(8, Math.round(cardW * 0.16));
  const gaps = Math.max(0, groups.length - 1) * groupGap;
  const step = n > 1 ? Math.min(cardW * 0.72, (width - 4 - cardW - gaps) / (n - 1)) : 0;
  const totalW = cardW + step * Math.max(0, n - 1) + gaps;
  let hx = (width - totalW) / 2 - step;
  let z = 10;
  const meldBars: { x: number; w: number }[] = [];
  const myTurnDiscard = game.phase === 'discard' && game.current === 0;

  groups.forEach((g, gi) => {
    if (gi > 0) hx += groupGap;
    const startX = hx + step;
    g.cards.forEach((c) => {
      hx += step;
      const isSel = selected === c.id;
      cards.push(
        <SlideCard
          key={`${deal}-${c.id}`}
          card={c}
          x={hx}
          y={handY - (isSel ? 12 : 0)}
          w={cardW}
          h={cardH}
          fromX={stockX}
          fromY={pileY}
          z={z++}
          selected={isSel}
          disabled={myTurnDiscard && c.id === game.takenFromDiscard}
          showIndexSuit
          ringColor={skin.accent}
          marker={game.drawn === c.id && game.current === 0 && game.phase === 'discard' ? skin.accent : undefined}
          cardBack={skin.cardBack}
          cardBackArt={skin.cardBackArt}
          onPress={myTurnDiscard ? onCard : undefined}
        />
      );
    });
    if (g.meld) meldBars.push({ x: startX, w: hx + cardW - startX });
  });

  // Opponent hand (face down, revealed after the hand ends)
  const opp = game.hands[1];
  const revealed = game.phase === 'round_end' || game.phase === 'match_end';
  const oppStep = opp.length > 1 ? Math.min(oppW * 0.55, (width * 0.8 - oppW) / (opp.length - 1)) : 0;
  const oppX0 = (width - (oppW + oppStep * (opp.length - 1))) / 2;
  opp.forEach((c, i) => {
    cards.push(
      <SlideCard
        key={`${deal}-${c.id}`}
        card={c}
        x={oppX0 + i * oppStep}
        y={2}
        w={oppW}
        h={oppH}
        fromX={stockX}
        fromY={pileY}
        z={z++}
        faceDown={!revealed}
        ringColor={skin.accent}
        cardBack={skin.cardBack}
        cardBackArt={skin.cardBackArt}
      />
    );
  });

  // Top of the discard pile
  game.discard.slice(-2).forEach((c, i, arr) => {
    const isTop = i === arr.length - 1;
    cards.push(
      <SlideCard
        key={`${deal}-${c.id}`}
        card={c}
        x={discardX}
        y={pileY}
        w={pw}
        h={ph}
        fromX={stockX}
        fromY={pileY}
        z={isTop ? 6 : 5}
        ringColor={skin.accent}
        cardBack={skin.cardBack}
        cardBackArt={skin.cardBackArt}
      />
    );
  });

  const myDraw = game.phase === 'draw' && game.current === 0;
  const dw = arrangement.deadwoodValue;

  let status: string;
  if (game.phase === 'draw') {
    status =
      game.current === 0
        ? L('Draw from the stock or the discard pile', 'اسحب من الكومة أو من المرمى')
        : L('Opponent is drawing…', 'الخصم يسحب…');
  } else if (game.phase === 'discard') {
    status =
      game.current === 0
        ? selected
          ? L('Tap again to discard, or Knock', 'اضغط مجدداً للرمي أو اطرق')
          : L('Pick a card to discard', 'اختر ورقة لترميها')
        : L('Opponent is discarding…', 'الخصم يرمي…');
  } else {
    status = L('Hand over', 'انتهت اليد');
  }

  return (
    <View style={{ width, height }}>
      {/* Table felt behind the piles */}
      <View
        style={[
          styles.felt,
          {
            left: 6,
            right: 6,
            top: midTop - 4,
            height: midH + 8,
            backgroundColor: skin.surfaceAlt,
            borderColor: skin.border,
          },
        ]}
      />

      {/* Stock */}
      <Pressable
        onPress={onStock}
        disabled={!myDraw}
        style={[styles.pile, { left: stockX, top: pileY, width: pw, height: ph }]}
      >
        {game.stock.length > 0 ? (
          <PlayingCard
            card={{ id: 'stock', suit: 'spades', rank: 1, faceUp: false }}
            width={pw}
            height={ph}
            highlighted={myDraw}
            cardBackColors={skin.cardBack}
            cardBackArt={skin.cardBackArt}
          />
        ) : (
          <View style={[styles.emptySlot, { borderColor: skin.border, width: pw, height: ph }]} />
        )}
        <View style={[styles.countPill, { backgroundColor: skin.accent }]}>
          <Text style={styles.countText}>{game.stock.length}</Text>
        </View>
      </Pressable>

      {/* Discard slot (tap to take the top card) */}
      <View
        style={[
          styles.emptySlot,
          styles.pile,
          { left: discardX, top: pileY, width: pw, height: ph, borderColor: skin.border },
        ]}
      />
      <Text
        style={[styles.pileLabel, { left: stockX, top: pileY + ph + 2, width: pw, color: skin.textMuted }]}
        numberOfLines={1}
      >
        {L('Stock', 'الكومة')}
      </Text>
      <Text
        style={[styles.pileLabel, { left: discardX, top: pileY + ph + 2, width: pw, color: skin.textMuted }]}
        numberOfLines={1}
      >
        {L('Discard', 'المرمى')}
      </Text>

      {/* Meld bars under the hand groups */}
      {meldBars.map((b, i) => (
        <View
          key={i}
          style={[
            styles.meldBar,
            { left: b.x, top: handY - 7, width: b.w, backgroundColor: skin.success },
          ]}
        />
      ))}

      {/* Info row: live deadwood + status */}
      <View style={[styles.infoRow, { top: infoY, height: infoH }]}>
        <View
          style={[
            styles.dwChip,
            { backgroundColor: dw <= 10 ? skin.success : skin.surface, borderColor: skin.border },
          ]}
        >
          <Text style={[styles.dwText, { color: dw <= 10 ? '#FFFFFF' : skin.text }]}>
            {L(`Deadwood ${dw}`, `الأوراق الحرة ${dw}`)}
          </Text>
        </View>
        <Text numberOfLines={1} style={[styles.status, { color: skin.text }]}>
          {status}
        </Text>
      </View>

      {cards}

      {/* Discard tap target above the top card */}
      {myDraw && game.discard.length > 0 && (
        <Pressable
          onPress={onDiscardPile}
          style={[
            styles.pile,
            styles.discardHit,
            { left: discardX, top: pileY, width: pw, height: ph, borderColor: skin.accent },
          ]}
        />
      )}

      {summary && revealed && (
        <HandSummary
          game={game}
          skin={skin}
          L={L}
          width={width}
          height={height}
          onNext={onNextHand}
        />
      )}
    </View>
  );
});

/* ---------------------------------- Summary ---------------------------------- */

function CardChips({ cards, skin }: { cards: CardData[]; skin: ArcadeSkin }) {
  return (
    <>
      {cards.map((c) => (
        <Text
          key={c.id}
          style={[
            styles.chipCard,
            { color: isRedSuit(c.suit) ? '#E11D48' : '#0F172A', borderColor: skin.border },
          ]}
        >
          {rankLabel(c.rank)}
          {SUIT_SYMBOLS[c.suit]}
        </Text>
      ))}
    </>
  );
}

function HandLine({
  title,
  melds,
  deadwood,
  value,
  skin,
  L,
}: {
  title: string;
  melds: Meld[];
  deadwood: CardData[];
  value: number;
  skin: ArcadeSkin;
  L: LFn;
}) {
  return (
    <View style={styles.handLine}>
      <Text style={[styles.lineTitle, { color: skin.text }]}>
        {title} · {L(`deadwood ${value}`, `حرة ${value}`)}
      </Text>
      <View style={styles.chipRow}>
        {melds.map((m, i) => (
          <View key={i} style={[styles.meldGroup, { borderColor: skin.success }]}>
            <CardChips cards={m.kind === 'run' ? sortCards(m.cards, 'suit') : m.cards} skin={skin} />
          </View>
        ))}
        {deadwood.length > 0 && (
          <View style={[styles.meldGroup, { borderColor: skin.danger, borderStyle: 'dashed' }]}>
            <CardChips cards={sortCards(deadwood, 'rank')} skin={skin} />
          </View>
        )}
      </View>
    </View>
  );
}

function HandSummary({
  game,
  skin,
  L,
  width,
  height,
  onNext,
}: {
  game: GinState;
  skin: ArcadeSkin;
  L: LFn;
  width: number;
  height: number;
  onNext: () => void;
}) {
  const s = game.summary!;
  const name = (p: 0 | 1) => (p === 0 ? L('You', 'أنت') : L('Opponent', 'الخصم'));
  let title: string;
  if (s.knocker === null) title = L('Stock ran out: no score', 'نفدت الكومة: بلا نقاط');
  else if (s.gin) title = L(`${name(s.knocker)}: Gin!`, `${name(s.knocker)}: جِن!`);
  else if (s.undercut) title = L(`Undercut by ${name(s.winner!)}!`, `ضربة مضادة من ${name(s.winner!)}!`);
  else title = L(`${name(s.knocker)} knocked`, `${name(s.knocker)} طرق`);

  const knockerTitle = s.knocker === null ? name(0) : name(s.knocker);
  const defenderTitle = s.knocker === null ? name(1) : name(s.knocker === 0 ? 1 : 0);

  return (
    <View style={[styles.overlay, { width, height }]}>
      <View
        style={[
          styles.panel,
          { width: Math.min(width - 8, 440), maxHeight: height - 8, backgroundColor: skin.surface, borderColor: skin.border },
        ]}
      >
        <ScrollView contentContainerStyle={styles.panelContent} showsVerticalScrollIndicator={false}>
          <Text style={[styles.panelTitle, { color: skin.text }]}>{title}</Text>
          {s.winner !== null && (
            <Text style={[styles.points, { color: s.winner === 0 ? skin.success : skin.danger }]}>
              {L(`${name(s.winner)} +${s.points}`, `${name(s.winner)} +${s.points}`)}
              {s.gin ? L('  (incl. 25 gin bonus)', '  (مع مكافأة 25)') : ''}
              {s.undercut ? L('  (incl. 25 undercut bonus)', '  (مع مكافأة 25)') : ''}
            </Text>
          )}
          <HandLine
            title={knockerTitle}
            melds={s.knockerMelds}
            deadwood={s.knockerDeadwood}
            value={s.knockerValue}
            skin={skin}
            L={L}
          />
          <HandLine
            title={defenderTitle}
            melds={s.defenderMelds}
            deadwood={s.defenderDeadwood}
            value={s.defenderValue}
            skin={skin}
            L={L}
          />
          {s.layoffs.length > 0 && (
            <View style={styles.handLine}>
              <Text style={[styles.lineTitle, { color: skin.textMuted }]}>{L('Laid off', 'أُلحقت')}</Text>
              <View style={styles.chipRow}>
                <CardChips cards={s.layoffs} skin={skin} />
              </View>
            </View>
          )}
          <Text style={[styles.totals, { color: skin.textMuted }]}>
            {L(
              `You ${game.scores[0]} · Opponent ${game.scores[1]}`,
              `أنت ${game.scores[0]} · الخصم ${game.scores[1]}`
            )}
          </Text>
          {game.phase === 'round_end' && (
            <Pressable onPress={onNext} style={({ pressed }) => [styles.nextBtn, pressed && { opacity: 0.85 }]}>
              <LinearGradient colors={skin.gradient} style={styles.nextFill}>
                <Text style={styles.nextText}>{L('Next hand', 'اليد التالية')}</Text>
              </LinearGradient>
            </Pressable>
          )}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  controls: { gap: 8 },
  controlRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  felt: { position: 'absolute', borderRadius: RADIUS.lg, borderWidth: 1, opacity: 0.85 },
  pile: { position: 'absolute' },
  emptySlot: { borderWidth: 2, borderStyle: 'dashed', borderRadius: 8 },
  discardHit: { zIndex: 50, elevation: 50, borderWidth: 2.5, borderRadius: 8 },
  countPill: {
    position: 'absolute',
    bottom: -6,
    right: -6,
    minWidth: 24,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  countText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' },
  pileLabel: {
    position: 'absolute',
    textAlign: 'center',
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  meldBar: { position: 'absolute', height: 4, borderRadius: 2 },
  infoRow: {
    position: 'absolute',
    left: 4,
    right: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dwChip: {
    paddingHorizontal: 10,
    height: 26,
    justifyContent: 'center',
    borderRadius: RADIUS.full,
    borderWidth: 1,
    ...SHADOWS.soft,
  },
  dwText: { fontSize: 12, fontWeight: '900' },
  status: { flex: 1, fontSize: 12, fontWeight: '700' },
  overlay: {
    position: 'absolute',
    left: 0,
    top: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    borderRadius: RADIUS.lg,
    zIndex: 100,
    elevation: 100,
  },
  panel: { borderRadius: RADIUS.lg, borderWidth: 1, overflow: 'hidden', ...SHADOWS.card },
  panelContent: { padding: 12, gap: 8, alignItems: 'stretch' },
  panelTitle: { fontSize: 17, fontWeight: '900', textAlign: 'center' },
  points: { fontSize: 14, fontWeight: '900', textAlign: 'center' },
  handLine: { gap: 4 },
  lineTitle: { fontSize: 12, fontWeight: '800' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  meldGroup: {
    flexDirection: 'row',
    gap: 2,
    borderWidth: 1.5,
    borderRadius: 8,
    padding: 2,
    backgroundColor: '#FFFFFF',
  },
  chipCard: {
    fontSize: 12,
    fontWeight: '900',
    paddingHorizontal: 3,
    paddingVertical: 1,
  },
  totals: { fontSize: 12, fontWeight: '800', textAlign: 'center' },
  nextBtn: { borderRadius: RADIUS.md, overflow: 'hidden' },
  nextFill: { paddingVertical: 10, alignItems: 'center', borderRadius: RADIUS.md },
  nextText: { color: '#FFFFFF', fontSize: 15, fontWeight: '900' },
});
