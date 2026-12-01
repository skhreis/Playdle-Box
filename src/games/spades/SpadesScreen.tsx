import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArcadeButton,
  ArcadeResult,
  ArcadeShell,
  HudChip,
  useGameTimer,
} from '../../components/ArcadeShell';
import { DragArena, DropZone, useCardDrag, ViewHandle, ViewRef } from '../../components/CardDrag';
import { DemoScript, DemoStep, useViewRegistry, ViewRegistry } from '../../components/GameDemo';
import { formatTime } from '../../components/GameHeader';
import { PlayingCard, SUIT_SYMBOLS } from '../../components/PlayingCard';
import { usePlayer } from '../../context/PlayerContext';
import type { ArcadeSkin } from '../../data/extraSkins';
import { useArcadeSkin } from '../../hooks/useArcadeSkin';
import { useGameSetting } from '../../hooks/useGameSetting';
import { useLocalText } from '../../hooks/useLocalText';
import { RADIUS, SHADOWS } from '../../theme';
import {
  aiBid,
  aiChooseCard,
  createSpadesMatch,
  currentWinner,
  Difficulty,
  legalCards,
  nextRound,
  placeBid,
  playCard,
  resolveTrick,
  SpadesState,
} from './engine';
import { applyDemoMove, cardName, demoAiTurn, planSpadesDemo, seatDifficulty, spadesDemoDeal } from './demo';
import { SlideCard } from './SlideCard';

type LFn = (en: string, ar: string) => string;
type Target = 300 | 200;

const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard'];

export default function SpadesScreen() {
  const skin = useArcadeSkin('spades');
  const L = useLocalText();
  const { triggerHaptic } = usePlayer();
  const [target, setTarget] = useState<Target>(300);
  const [difficulty, setDifficulty] = useGameSetting<Difficulty>('spades.difficulty', 'medium', DIFFICULTIES);
  const [game, setGame] = useState<SpadesState>(() => createSpadesMatch(300));
  const [sweep, setSweep] = useState(false);
  const [roundKey, setRoundKey] = useState(0);
  const [result, setResult] = useState<ArcadeResult | null>(null);
  const [demoActive, setDemoActive] = useState(false);
  const seconds = useGameTimer(result === null && !demoActive, roundKey);
  const secondsRef = useRef(0);
  const registry = useViewRegistry();
  const latestGame = useRef(game);
  useEffect(() => {
    secondsRef.current = seconds;
  }, [seconds]);
  useEffect(() => {
    latestGame.current = game;
  }, [game]);

  const names = useMemo(
    () => [L('You', 'أنت'), L('West', 'الغرب'), L('Partner', 'الشريك'), L('East', 'الشرق')],
    [L]
  );

  const newGame = useCallback(
    (t: Target = target) => {
      setTarget(t);
      setGame(createSpadesMatch(t));
      setSweep(false);
      setResult(null);
      setRoundKey((k) => k + 1);
    },
    [target]
  );

  // AI turns, trick collection and the end of the match all run on timers
  useEffect(() => {
    if (result) return;
    // During a demo the AI plays on a fixed random stream, so the scripted opening stays legal.
    if (game.phase === 'bidding' && game.current !== 0) {
      const id = setTimeout(() => {
        if (demoActive) setGame(demoAiTurn(game, difficulty));
        else setGame(placeBid(game, game.current, aiBid(game, game.current, seatDifficulty(game.current, difficulty))));
      }, 650);
      return () => clearTimeout(id);
    }
    if (game.phase === 'playing' && game.current !== 0) {
      const id = setTimeout(() => {
        if (demoActive) {
          setGame(demoAiTurn(game, difficulty));
          return;
        }
        const card = aiChooseCard(game, game.current, seatDifficulty(game.current, difficulty));
        setGame(playCard(game, game.current, card.id));
      }, 600);
      return () => clearTimeout(id);
    }
    if (game.phase === 'trick_end') {
      const a = setTimeout(() => setSweep(true), 700);
      const b = setTimeout(() => {
        setSweep(false);
        setGame(resolveTrick(game));
      }, 1050);
      return () => {
        clearTimeout(a);
        clearTimeout(b);
      };
    }
    if (game.phase === 'match_end') {
      const id = setTimeout(() => {
        const won = game.winnerTeam === 0;
        setResult({
          outcome: won ? 'win' : 'loss',
          title: won ? L('Match won!', 'فزت بالمباراة!') : L('Match lost', 'خسرت المباراة'),
          subtitle: L(`First to ${game.target}`, `الأول إلى ${game.target}`),
          timeSec: secondsRef.current,
          score: Math.max(0, game.scores[0]),
          stats: [
            { label: L('Your team', 'فريقك'), value: String(game.scores[0]) },
            { label: L('Opponents', 'الخصوم'), value: String(game.scores[1]) },
            { label: L('Rounds', 'الجولات'), value: String(game.round) },
          ],
        });
      }, 1600);
      return () => clearTimeout(id);
    }
  }, [demoActive, difficulty, game, result, L]);

  const onPlay = useCallback(
    (id: string) => {
      triggerHaptic('light');
      setGame((g) => playCard(g, 0, id));
    },
    [triggerHaptic]
  );

  const onBid = useCallback(
    (bid: number) => {
      triggerHaptic('medium');
      setGame((g) => placeBid(g, 0, bid));
    },
    [triggerHaptic]
  );

  const onNextRound = useCallback(() => {
    triggerHaptic('light');
    setGame((g) => (g.phase === 'round_end' ? nextRound(g) : g));
  }, [triggerHaptic]);

  // "Watch a demo": a fixed deal against the AI (at your difficulty, with a
  // fixed random stream) where your bid and first cards play by themselves.
  const buildDemo = useCallback((): DemoScript | null => {
    const deal = spadesDemoDeal();
    const plan = planSpadesDemo(difficulty);
    if (plan.length === 0) return null;
    const saved = { game: latestGame.current, sweep, result };

    const moveSteps = plan.map(({ before, move }): DemoStep => {
      if (move.kind === 'bid') {
        return {
          titleEn: 'Bid your tricks',
          titleAr: 'اطلب أكلاتك',
          textEn: `First, say how many tricks you expect to win. Count aces, kings and high spades: this hand is worth about ${move.bid}.`,
          textAr: `أولاً، قل كم أكلة تتوقع أن تربح. عُدّ الآسات والملوك والبستوني العالي: هذه اليد تكفي لطلب ${move.bid} تقريباً.`,
          waitFor: () => latestGame.current.phase === 'bidding' && latestGame.current.current === 0,
          focus: () => registry.rect('sp-bid'),
          run: () => {
            if (applyDemoMove(latestGame.current, move)) onBid(move.bid);
          },
        };
      }
      const card = before.hands[0].find((c) => c.id === move.cardId)!;
      const name = cardName(card);
      const led = before.trick[0]?.card.suit;
      const ledSym = led ? SUIT_SYMBOLS[led] : '';
      const after = applyDemoMove(before, move);
      const winning = after && after.trick.length ? currentWinner(after.trick).player : null;
      const partnerAhead = before.trick.length > 0 && currentWinner(before.trick).player === 2;
      let text: { titleEn: string; titleAr: string; textEn: string; textAr: string };
      if (move.lesson === 'follow') {
        const why =
          winning === 0
            ? { en: `The ${name} takes the lead in this trick.`, ar: `ورقة ${name} تتقدّم في هذه الأكلة.` }
            : partnerAhead
              ? { en: 'Your partner is already winning, so play low.', ar: 'شريكك يربح الأكلة، فالعب ورقة منخفضة.' }
              : { en: `The ${name} can’t win it, so it’s a cheap card to give up.`, ar: `ورقة ${name} لن تربح، فهي ورقة رخيصة تتخلى عنها.` };
        text = {
          titleEn: 'Follow suit',
          titleAr: 'اتبع النوع',
          textEn: `${ledSym} was led, so you must play a ${ledSym} if you have one. ${why.en}`,
          textAr: `بدأت الأكلة بـ${ledSym}، فعليك اللعب من النوع نفسه إن كان لديك. ${why.ar}`,
        };
      } else if (move.lesson === 'trump') {
        text = {
          titleEn: 'Spades are trump',
          titleAr: 'البستوني هو الحاكم',
          textEn: `You have no ${ledSym} left, so trump with the ${name}. Any spade beats every other suit.`,
          textAr: `لم يبقَ لديك ${ledSym}، فاقطع بورقة ${name}. أي ورقة بستوني تغلب كل الأنواع الأخرى.`,
        };
      } else if (move.lesson === 'throw') {
        text = {
          titleEn: 'Throw off',
          titleAr: 'تخلَّص من ورقة',
          textEn: `You have no ${ledSym}, so give up a low card you don’t need: the ${name}.`,
          textAr: `ليس لديك ${ledSym}، فتخلَّص من ورقة منخفضة لا تحتاجها: ${name}.`,
        };
      } else if (before.played.length === 0) {
        text = {
          titleEn: 'Lead a trick',
          titleAr: 'ابدأ أكلة',
          textEn: `You lead the first trick with the ${name}. Spades can’t be led until one has been played.`,
          textAr: `تبدأ الأكلة الأولى بورقة ${name}. لا يجوز البدء بالبستوني قبل أن يُلعب.`,
        };
      } else {
        text = {
          titleEn: 'Your lead',
          titleAr: 'دورك في البدء',
          textEn: `You won the last trick, so you lead the next one. Play the ${name}.`,
          textAr: `ربحت الأكلة السابقة، فتبدأ الأكلة التالية. العب ${name}.`,
        };
      }
      return {
        ...text,
        waitFor: () => latestGame.current.phase === 'playing' && latestGame.current.current === 0,
        focus: () => registry.union([card.id, 'sp-spot', ...before.trick.map((t) => t.card.id)]),
        run: () => {
          if (applyDemoMove(latestGame.current, move)) onPlay(move.cardId);
        },
      };
    });

    return {
      setup: () => {
        setDemoActive(true);
        setGame(deal);
        setSweep(false);
        setResult(null);
      },
      teardown: () => {
        setGame(saved.game);
        setSweep(saved.sweep);
        setResult(saved.result);
        setDemoActive(false);
      },
      steps: [
        {
          titleEn: 'The goal',
          titleAr: 'الهدف',
          textEn: `You and your partner (top) play against West and East. Make the tricks your team bids; the first team to ${deal.target} wins.`,
          textAr: `تلعب أنت وشريكك (في الأعلى) ضد الغرب والشرق. حقّقوا الأكلات التي طلبها فريقكم، وأول فريق يبلغ ${deal.target} يفوز.`,
          focus: () => registry.union(['sp-table', ...deal.hands[0].map((c) => c.id)]),
          readMs: 4200,
        },
        ...moveSteps,
        {
          titleEn: 'Your turn',
          titleAr: 'دورك الآن',
          textEn: 'Win only the tricks you need: extras become bags, and every 10 bags cost 100. Save high spades for when they count.',
          textAr: 'اربح الأكلات التي تحتاجها فقط: الزائدة تصبح أكياساً، وكل 10 أكياس تخصم 100. واحتفظ بالبستوني العالي لوقته.',
        },
      ],
    };
  }, [difficulty, onBid, onPlay, registry, result, sweep]);

  const usLabel = L('Us', 'نحن');
  const themLabel = L('Them', 'هم');

  const diffLabels: Record<Difficulty, string> = {
    easy: L('Easy', 'سهل'),
    medium: L('Medium', 'متوسط'),
    hard: L('Hard', 'صعب'),
  };

  return (
    <ArcadeShell
      game="spades"
      demo={buildDemo}
      roundKey={roundKey}
      onNewGame={() => newGame()}
      result={result}
      hud={
        <>
          <HudChip skin={skin} icon="time-outline" value={formatTime(seconds)} />
          <HudChip
            skin={skin}
            icon="people"
            label={usLabel}
            value={`${game.scores[0]} · ${game.bags[0]}b`}
            highlight
          />
          <HudChip
            skin={skin}
            icon="people-outline"
            label={themLabel}
            value={`${game.scores[1]} · ${game.bags[1]}b`}
          />
          <HudChip skin={skin} icon="flag-outline" value={`${L('To', 'إلى')} ${game.target}`} />
        </>
      }
      controls={
        <View style={styles.controlRow}>
          <ArcadeButton
            skin={skin}
            label={L('Match 300', 'مباراة 300')}
            icon="trophy-outline"
            variant="secondary"
            active={target === 300}
            onPress={() => newGame(300)}
          />
          <ArcadeButton
            skin={skin}
            label={L('Quick 200', 'سريعة 200')}
            icon="flash-outline"
            variant="secondary"
            active={target === 200}
            onPress={() => newGame(200)}
          />
          {DIFFICULTIES.map((d) => (
            <ArcadeButton
              key={d}
              skin={skin}
              label={diffLabels[d]}
              variant="secondary"
              active={difficulty === d}
              onPress={() => {
                if (d === difficulty) return;
                setDifficulty(d);
                newGame();
              }}
            />
          ))}
        </View>
      }
    >
      {({ width, height, celebrate }) => (
        <SpadesBoard
          key={demoActive ? 'demo' : 'game'}
          registry={registry}
          game={game}
          sweep={sweep}
          width={width}
          height={height}
          skin={skin}
          names={names}
          L={L}
          celebrate={celebrate}
          onPlay={onPlay}
          onBid={onBid}
          onNextRound={onNextRound}
        />
      )}
    </ArcadeShell>
  );
}

/* ---------------------------------- Board ---------------------------------- */

interface BoardProps {
  /** Finds cards and table spots for demo spotlights. */
  registry: ViewRegistry;
  game: SpadesState;
  sweep: boolean;
  width: number;
  height: number;
  skin: ArcadeSkin;
  names: string[];
  L: LFn;
  celebrate: (label: string, color?: string) => void;
  onPlay: (id: string) => void;
  onBid: (bid: number) => void;
  onNextRound: () => void;
}

const SpadesBoard = React.memo(function SpadesBoard({
  registry,
  game,
  sweep,
  width,
  height,
  skin,
  names,
  L,
  celebrate,
  onPlay,
  onBid,
  onNextRound,
}: BoardProps) {
  const [selected, setSelected] = useState<string | null>(null);

  const myTurn = game.phase === 'playing' && game.current === 0;
  const legalIds = useMemo(
    () => (myTurn ? new Set(legalCards(game, 0).map((c) => c.id)) : new Set<string>()),
    [game, myTurn]
  );

  // Celebrate good round results
  const summary = game.summary;
  useEffect(() => {
    if (!summary) return;
    const us = summary.teams[0];
    if (us.nils.some((n) => n.made)) celebrate(L('Nil made!', 'نجح الصفر!'));
    else if (us.made && us.bid > 0) celebrate(L('Contract made!', 'تحقق الطلب!'));
  }, [summary, celebrate, L]);

  const handleCard = useCallback(
    (id: string) => {
      if (!legalIds.has(id)) return;
      if (selected === id) {
        setSelected(null);
        onPlay(id);
      } else {
        setSelected(id);
      }
    },
    [legalIds, onPlay, selected]
  );

  // Drag a legal card into the middle of the table to play it (like Solitaire).
  const drag = useCardDrag<string, 'trick'>({
    enabled: myTurn,
    canDrop: (p) => myTurn && legalIds.has(p.source),
    onDrop: (p) => {
      setSelected(null);
      onPlay(p.source);
    },
    onPickUp: () => setSelected(null),
    renderCard: (card, w, h) => (
      <PlayingCard
        card={card}
        width={w}
        height={h}
        cardBackColors={skin.cardBack}
        cardBackArt={skin.cardBackArt}
      />
    ),
  });

  const onCardPressIn = useCallback(
    (id: string, view: ViewRef) => {
      if (!myTurn) return; // any card lifts; an illegal one glides back (like Solitaire)
      const card = game.hands[0].find((c) => c.id === id);
      if (card) drag.arm({ source: id, cards: [card] }, view);
    },
    [drag, game.hands, myTurn]
  );

  /* ------------------------------ Geometry ------------------------------ */
  const cardW = Math.max(30, Math.min(72, Math.floor(width / 6.5), Math.floor((height * 0.22) / 1.42)));
  const cardH = Math.round(cardW * 1.42);
  const handY = height - cardH - 2;
  const statusH = 24;
  const statusY = handY - statusH - 10;
  const sideW = Math.round(Math.min(96, Math.max(62, width * 0.19)));
  const topH = 40;
  const areaX = sideW;
  const areaW = width - sideW * 2;
  const areaY = topH + 4;
  const areaH = Math.max(40, statusY - 4 - areaY);
  const tw = Math.max(26, Math.min(cardW, Math.floor(areaW / 3.3), Math.floor(areaH / 2.05 / 1.42)));
  const th = Math.round(tw * 1.42);
  const cx = areaX + areaW / 2;
  const cy = areaY + areaH / 2;

  const trickSpot = (seat: number) => {
    if (seat === 0) return { x: cx - tw / 2, y: areaY + areaH - th };
    if (seat === 2) return { x: cx - tw / 2, y: areaY };
    if (seat === 1) return { x: cx - tw * 1.65, y: cy - th / 2 };
    return { x: cx + tw * 0.65, y: cy - th / 2 };
  };
  const seatSpot = (seat: number) => {
    if (seat === 0) return { x: cx - tw / 2, y: height - th };
    if (seat === 2) return { x: cx - tw / 2, y: -th * 0.4 };
    if (seat === 1) return { x: 2, y: cy - th / 2 };
    return { x: width - tw - 2, y: cy - th / 2 };
  };

  // Hand: overlapped, with a small gap between suits
  const hand = game.hands[0];
  const suitGap = Math.round(cardW * 0.14);
  let changes = 0;
  for (let i = 1; i < hand.length; i++) if (hand[i].suit !== hand[i - 1].suit) changes++;
  const n = hand.length;
  const step = n > 1 ? Math.min(cardW * 0.78, (width - 4 - cardW - changes * suitGap) / (n - 1)) : 0;
  const totalW = cardW + step * Math.max(0, n - 1) + changes * suitGap;
  let hx = (width - totalW) / 2;

  const cards: React.ReactNode[] = [];
  hand.forEach((c, i) => {
    if (i > 0) hx += step + (c.suit !== hand[i - 1].suit ? suitGap : 0);
    const isSel = selected === c.id && legalIds.has(c.id);
    cards.push(
      <SlideCard
        key={c.id}
        card={c}
        x={hx}
        y={handY - (isSel ? 12 : 0)}
        w={cardW}
        h={cardH}
        fromX={width / 2 - cardW / 2}
        fromY={cy - cardH / 2}
        z={10 + i}
        selected={isSel}
        disabled={game.phase === 'playing' && !legalIds.has(c.id)}
        showIndexSuit
        ringColor={skin.accent}
        cardBack={skin.cardBack}
        cardBackArt={skin.cardBackArt}
        onPress={myTurn ? handleCard : undefined}
        onPressIn={myTurn ? onCardPressIn : undefined}
        hidden={drag.draggingIds.has(c.id)}
        register={registry.tag(c.id)}
      />
    );
  });

  game.trick.forEach((tp, i) => {
    const spot =
      sweep && game.lastTrickWinner !== null ? seatSpot(game.lastTrickWinner) : trickSpot(tp.player);
    const from = seatSpot(tp.player);
    cards.push(
      <SlideCard
        key={tp.card.id}
        card={tp.card}
        x={spot.x}
        y={spot.y}
        w={tw}
        h={th}
        fromX={from.x}
        fromY={from.y}
        z={40 + i}
        ringColor={skin.accent}
        cardBack={skin.cardBack}
        cardBackArt={skin.cardBackArt}
        snap={drag.landedIds.has(tp.card.id)}
        register={registry.tag(tp.card.id)}
      />
    );
  });

  /* ------------------------------ Status ------------------------------ */
  const bidText = (p: number) => {
    const b = game.bids[p];
    if (b === null) return game.phase === 'bidding' && game.current === p ? '…' : '–';
    return b === 0 ? L('Nil', 'صفر') : String(b);
  };

  let status: string;
  if (game.phase === 'bidding') {
    status =
      game.current === 0
        ? L('Choose your bid', 'اختر طلبك')
        : L(`${names[game.current]} is bidding…`, `${names[game.current]} يطلب…`);
  } else if (game.phase === 'playing') {
    if (game.current === 0) {
      status = selected
        ? L('Tap again to play', 'اضغط مجدداً للعب')
        : L('Your turn', 'دورك');
    } else {
      status = L(`${names[game.current]} is playing…`, `${names[game.current]} يلعب…`);
    }
  } else if (game.phase === 'trick_end' && game.lastTrickWinner !== null) {
    status = L(
      `${names[game.lastTrickWinner]} takes the trick`,
      `${names[game.lastTrickWinner]} يأخذ اللمّة`
    );
  } else {
    status = L('Round over', 'انتهت الجولة');
  }

  const seatActive = (p: number) =>
    (game.phase === 'playing' || game.phase === 'bidding') && game.current === p;

  // The drop zone covers the felt; a dropped card lands centred on your trick spot.
  const zoneX = areaX + 4;
  const zoneY = areaY - 2;
  const mySpot = trickSpot(0);
  const land = {
    x: mySpot.x + tw / 2 - cardW / 2 - zoneX,
    y: mySpot.y + th / 2 - cardH / 2 - zoneY,
  };

  return (
    <DragArena drag={drag} style={{ width, height }}>
      <SeatBadge
        skin={skin}
        name={names[2]}
        line={`${L('Bid', 'طلب')} ${bidText(2)} · ${L('Won', 'ربح')} ${game.tricks[2]}`}
        active={seatActive(2)}
        partner
        style={{ position: 'absolute', top: 0, left: cx - 75, width: 150, height: topH }}
      />
      <SeatBadge
        skin={skin}
        name={names[1]}
        line={`${L('Bid', 'طلب')} ${bidText(1)}`}
        line2={`${L('Won', 'ربح')} ${game.tricks[1]}`}
        active={seatActive(1)}
        style={{ position: 'absolute', left: 0, top: cy - 32, width: sideW - 6, height: 64 }}
      />
      <SeatBadge
        skin={skin}
        name={names[3]}
        line={`${L('Bid', 'طلب')} ${bidText(3)}`}
        line2={`${L('Won', 'ربح')} ${game.tricks[3]}`}
        active={seatActive(3)}
        style={{ position: 'absolute', right: 0, top: cy - 32, width: sideW - 6, height: 64 }}
      />

      <View
        ref={registry.tag('sp-table')}
        collapsable={false}
        style={[
          styles.tableFelt,
          {
            left: areaX + 4,
            top: areaY - 2,
            width: areaW - 8,
            height: areaH + 4,
            backgroundColor: skin.surfaceAlt,
            borderColor: skin.border,
          },
        ]}
      />
      {/* Your spot on the table, for demo spotlights */}
      <View
        ref={registry.tag('sp-spot')}
        collapsable={false}
        pointerEvents="none"
        style={{ position: 'absolute', left: mySpot.x, top: mySpot.y, width: tw, height: th }}
      />

      <DropZone
        drag={drag}
        id="trick"
        target="trick"
        land={land}
        highlightColor={skin.accent}
        style={[styles.dropZone, { left: zoneX, top: zoneY, width: areaW - 8, height: areaH + 4 }]}
      />

      <View
        style={[
          styles.statusBar,
          {
            top: statusY,
            height: statusH,
            backgroundColor: myTurn ? skin.accent : skin.surface,
            borderColor: myTurn ? skin.accent : skin.border,
          },
        ]}
      >
        <Text
          numberOfLines={1}
          style={[styles.statusText, { color: myTurn ? '#FFFFFF' : skin.text }]}
        >
          {`${names[0]} · ${L('Bid', 'طلب')} ${bidText(0)} · ${L('Won', 'ربح')} ${game.tricks[0]}  |  ${status}`}
        </Text>
        {game.spadesBroken && (
          <Ionicons name="flash" size={13} color={myTurn ? '#FFFFFF' : skin.accent} />
        )}
      </View>

      {cards}

      {game.phase === 'bidding' && game.current === 0 && (
        <BidPicker
          key={`bid-${game.round}`}
          register={registry.tag('sp-bid')}
          skin={skin}
          L={L}
          names={names}
          bids={game.bids}
          width={width}
          height={statusY - 2}
          onBid={onBid}
        />
      )}

      {(game.phase === 'round_end' || game.phase === 'match_end') && game.summary && (
        <RoundPanel
          skin={skin}
          L={L}
          game={game}
          width={width}
          height={height}
          onNext={onNextRound}
        />
      )}
    </DragArena>
  );
});

/* ---------------------------------- Pieces ---------------------------------- */

function SeatBadge({
  skin,
  name,
  line,
  line2,
  active,
  partner = false,
  style,
}: {
  skin: ArcadeSkin;
  name: string;
  line: string;
  line2?: string;
  active: boolean;
  partner?: boolean;
  style: object;
}) {
  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: active ? skin.accent : skin.surface,
          borderColor: active ? skin.accent : partner ? skin.pieceA : skin.border,
        },
        style,
      ]}
    >
      <Text numberOfLines={1} style={[styles.badgeName, { color: active ? '#FFFFFF' : skin.text }]}>
        {name}
      </Text>
      <Text numberOfLines={1} style={[styles.badgeLine, { color: active ? '#FFFFFF' : skin.textMuted }]}>
        {line}
      </Text>
      {line2 ? (
        <Text numberOfLines={1} style={[styles.badgeLine, { color: active ? '#FFFFFF' : skin.textMuted }]}>
          {line2}
        </Text>
      ) : null}
    </View>
  );
}

function BidPicker({
  register,
  skin,
  L,
  names,
  bids,
  width,
  height,
  onBid,
}: {
  /** Callback ref on the panel (demo spotlights). */
  register?: (el: ViewHandle | null) => void;
  skin: ArcadeSkin;
  L: LFn;
  names: string[];
  bids: (number | null)[];
  width: number;
  height: number;
  onBid: (bid: number) => void;
}) {
  const [pick, setPick] = useState<number | null>(null);
  // Short, wide boards (landscape) get a single row of 14
  const oneRow = height < 230 && width >= 440;
  const cols = oneRow ? 14 : 7;
  const rows = oneRow ? 1 : 2;
  const panelW = Math.min(width - 8, oneRow ? 480 : 420);
  const btn = Math.max(
    26,
    Math.min(46, Math.floor((panelW - 24) / cols) - 4, Math.floor((height - 118) / rows) - 4)
  );
  const others = [1, 2, 3]
    .map((p) => `${names[p]}: ${bids[p] === null ? '–' : bids[p] === 0 ? L('Nil', 'صفر') : bids[p]}`)
    .join('   ');

  return (
    <View style={[styles.overlay, { width, height }]}>
      <View
        ref={register}
        collapsable={false}
        style={[
          styles.panel,
          { width: panelW, backgroundColor: skin.surface, borderColor: skin.border },
        ]}
      >
        <Text style={[styles.panelTitle, { color: skin.text }]}>{L('Your bid', 'طلبك')}</Text>
        <Text numberOfLines={1} style={[styles.panelSub, { color: skin.textMuted }]}>
          {others}
        </Text>
        <View style={[styles.bidGrid, { width: (btn + 4) * cols }]}>
          {Array.from({ length: 14 }, (_, b) => {
            const on = pick === b;
            return (
              <Pressable
                key={b}
                onPress={() => setPick(b)}
                style={[
                  styles.bidBtn,
                  {
                    width: btn,
                    height: btn,
                    backgroundColor: on ? skin.accent : skin.surfaceAlt,
                    borderColor: on ? skin.accent : skin.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.bidBtnText,
                    { color: on ? '#FFFFFF' : skin.text, fontSize: b === 0 ? 11 : 15 },
                  ]}
                >
                  {b === 0 ? L('Nil', 'صفر') : b}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable
          disabled={pick === null}
          onPress={() => pick !== null && onBid(pick)}
          style={({ pressed }) => [
            styles.confirm,
            { opacity: pick === null ? 0.45 : pressed ? 0.85 : 1 },
          ]}
        >
          <LinearGradient colors={skin.gradient} style={styles.confirmFill}>
            <Text style={styles.confirmText}>
              {pick === null
                ? L('Pick a number', 'اختر رقماً')
                : pick === 0
                  ? L('Bid Nil', 'اطلب صفر')
                  : L(`Bid ${pick}`, `اطلب ${pick}`)}
            </Text>
          </LinearGradient>
        </Pressable>
      </View>
    </View>
  );
}

function RoundPanel({
  skin,
  L,
  game,
  width,
  height,
  onNext,
}: {
  skin: ArcadeSkin;
  L: LFn;
  game: SpadesState;
  width: number;
  height: number;
  onNext: () => void;
}) {
  const s = game.summary!;
  const teamNames = [L('Your team', 'فريقك'), L('Opponents', 'الخصوم')];
  const nilNames = [L('You', 'أنت'), L('West', 'الغرب'), L('Partner', 'الشريك'), L('East', 'الشرق')];
  const notes: string[] = [];
  s.teams.forEach((t, i) => {
    for (const nl of t.nils) {
      notes.push(
        nl.made
          ? L(`${nilNames[nl.player]}: Nil made +100`, `${nilNames[nl.player]}: نجح الصفر +100`)
          : L(`${nilNames[nl.player]}: Nil failed −100`, `${nilNames[nl.player]}: فشل الصفر −100`)
      );
    }
    if (t.bagPenalty) notes.push(L(`${teamNames[i]}: 10 bags −100`, `${teamNames[i]}: 10 أكياس −100`));
  });
  const compact = height < 300;

  return (
    <View style={[styles.overlay, styles.overlayDim, { width, height }]}>
      <View
        style={[
          styles.panel,
          {
            width: Math.min(width - 8, 400),
            backgroundColor: skin.surface,
            borderColor: skin.border,
            paddingVertical: compact ? 8 : 14,
            gap: compact ? 4 : 8,
          },
        ]}
      >
        <Text style={[styles.panelTitle, { color: skin.text }]}>
          {game.phase === 'match_end'
            ? game.winnerTeam === 0
              ? L('Your team wins the match!', 'فريقك فاز بالمباراة!')
              : L('Opponents win the match', 'الخصوم فازوا بالمباراة')
            : L(`Round ${s.round} summary`, `ملخص الجولة ${s.round}`)}
        </Text>
        <View style={styles.tableRow}>
          <Text style={[styles.cellName, styles.headCell, { color: skin.textMuted }]} />
          {[L('Bid', 'طلب'), L('Won', 'ربح'), L('Pts', 'نقاط'), L('Total', 'المجموع')].map((h) => (
            <Text key={h} style={[styles.cell, styles.headCell, { color: skin.textMuted }]}>
              {h}
            </Text>
          ))}
        </View>
        {s.teams.map((t, i) => (
          <View
            key={i}
            style={[styles.tableRow, { backgroundColor: skin.surfaceAlt, borderRadius: RADIUS.sm }]}
          >
            <Text numberOfLines={1} style={[styles.cellName, { color: i === 0 ? skin.pieceA : skin.text }]}>
              {teamNames[i]}
            </Text>
            <Text style={[styles.cell, { color: skin.text }]}>{t.bid}</Text>
            <Text style={[styles.cell, { color: skin.text }]}>{t.tricks}</Text>
            <Text style={[styles.cell, { color: t.points >= 0 ? skin.success : skin.danger }]}>
              {t.points > 0 ? `+${t.points}` : t.points}
            </Text>
            <Text style={[styles.cell, { color: skin.text }]}>{s.totals[i]}</Text>
          </View>
        ))}
        <Text style={[styles.panelSub, { color: skin.textMuted }]}>
          {L(`Bags: ${s.bags[0]} / ${s.bags[1]}`, `الأكياس: ${s.bags[0]} / ${s.bags[1]}`)}
          {notes.length ? `   ${notes.join(' · ')}` : ''}
        </Text>
        {game.phase === 'round_end' && (
          <Pressable onPress={onNext} style={({ pressed }) => [styles.confirm, pressed && { opacity: 0.85 }]}>
            <LinearGradient colors={skin.gradient} style={styles.confirmFill}>
              <Text style={styles.confirmText}>{L('Next round', 'الجولة التالية')}</Text>
            </LinearGradient>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  controlRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  dropZone: { position: 'absolute', zIndex: 5 },
  tableFelt: {
    position: 'absolute',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    opacity: 0.85,
  },
  badge: {
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    ...SHADOWS.soft,
  },
  badgeName: { fontSize: 13, fontWeight: '900' },
  badgeLine: { fontSize: 11, fontWeight: '700' },
  statusBar: {
    position: 'absolute',
    left: 4,
    right: 4,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  statusText: { fontSize: 12, fontWeight: '800', flexShrink: 1 },
  overlay: {
    position: 'absolute',
    left: 0,
    top: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
    elevation: 100,
  },
  overlayDim: { backgroundColor: 'rgba(15, 23, 42, 0.45)', borderRadius: RADIUS.lg },
  panel: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 12,
    alignItems: 'center',
    gap: 8,
    ...SHADOWS.card,
  },
  panelTitle: { fontSize: 17, fontWeight: '900', textAlign: 'center' },
  panelSub: { fontSize: 12, fontWeight: '700', textAlign: 'center' },
  bidGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  bidBtn: {
    margin: 2,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bidBtnText: { fontWeight: '900' },
  confirm: { alignSelf: 'stretch', borderRadius: RADIUS.md, overflow: 'hidden' },
  confirmFill: { paddingVertical: 10, alignItems: 'center', borderRadius: RADIUS.md },
  confirmText: { color: '#FFFFFF', fontSize: 15, fontWeight: '900' },
  tableRow: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  headCell: { fontSize: 11 },
  cellName: { flex: 1.8, fontSize: 13, fontWeight: '900' },
  cell: { flex: 1, fontSize: 13, fontWeight: '800', textAlign: 'center' },
});
