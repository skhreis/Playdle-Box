import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GameBackground } from '../../components/GameBackground';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useLanguage } from '../../context/LanguageContext';
import { usePlayer } from '../../context/PlayerContext';
import { useAds } from '../../context/AdContext';
import { formatTime, GameHeader } from '../../components/GameHeader';
import { VictoryModal } from '../../components/VictoryModal';
import { NeedHintsModal } from '../../components/NeedHintsModal';
import { DopamineBurst, DopamineEvent } from '../../components/DopamineBurst';
import {
  CrosswordPuzzle,
  CrosswordSize,
  Direction,
  generateCrossword,
  PlacedWord,
} from '../../games/crossword/generator';
import { COLORS, RADIUS, SHADOWS } from '../../theme';
import { DemoScript, useGameDemo, useViewRegistry } from '../../components/GameDemo';
import type { ViewHandle } from '../../components/CardDrag';
import { crosswordDemoDeal, planCrosswordDemo } from '../../games/crossword/demo';
import { useLatest, useStableCallback } from '../../games/words/useLatest';

const SIZES: CrosswordSize[] = ['mini', 'standard', 'big'];
const KEYBOARD_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M', 'DEL'],
];

function getWordCells(w: PlacedWord): { r: number; c: number }[] {
  const cells: { r: number; c: number }[] = [];
  for (let i = 0; i < w.word.length; i++) {
    cells.push({
      r: w.row + (w.direction === 'down' ? i : 0),
      c: w.col + (w.direction === 'across' ? i : 0),
    });
  }
  return cells;
}

function pickRandom<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function AnimatedCrosswordCell({
  cellSize,
  bgColor,
  flashDelayMs,
  flashNonce,
  num,
  numColor,
  userChar,
  letterColor,
  onPress,
  register,
}: {
  cellSize: number;
  bgColor: string;
  flashDelayMs: number | null;
  flashNonce: number;
  num: number | null;
  numColor: string;
  userChar: string;
  letterColor: string;
  onPress: () => void;
  register: (el: ViewHandle | null) => void;
}) {
  const [scale] = useState(() => new Animated.Value(1));
  const [flashOpacity] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (flashDelayMs === null || flashNonce === 0) return;
    scale.setValue(1);
    flashOpacity.setValue(0);
    Animated.sequence([
      Animated.delay(flashDelayMs),
      Animated.parallel([
        Animated.sequence([
          Animated.spring(scale, {
            toValue: 1.2,
            friction: 5,
            tension: 200,
            useNativeDriver: true,
          }),
          Animated.spring(scale, {
            toValue: 1,
            friction: 6,
            tension: 150,
            useNativeDriver: true,
          }),
        ]),
        Animated.sequence([
          Animated.timing(flashOpacity, {
            toValue: 1,
            duration: 140,
            useNativeDriver: true,
          }),
          Animated.timing(flashOpacity, {
            toValue: 0,
            duration: 380,
            useNativeDriver: true,
          }),
        ]),
      ]),
    ]).start();
  }, [flashDelayMs, flashNonce, flashOpacity, scale]);

  return (
    <Pressable ref={register} onPress={onPress}>
      <Animated.View
        style={[
          styles.cell,
          {
            width: cellSize,
            height: cellSize,
            backgroundColor: bgColor,
            transform: [{ scale }],
          },
        ]}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: '#10B981', opacity: flashOpacity },
          ]}
        />
        {num !== null && <Text style={[styles.cellNum, { color: numColor }]}>{num}</Text>}
        <Text
          style={[
            styles.cellLetter,
            {
              fontSize: Math.max(13, Math.round(cellSize * 0.52)),
              color: letterColor,
            },
          ]}
        >
          {userChar}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

export default function CrosswordScreen() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const { t, isRTL } = useLanguage();
  const {
    crosswordSkin,
    recordGameStart,
    recordGameWin,
    consumeHint,
    claimHintAdReward,
    triggerHaptic,
  } = usePlayer();
  const { recordGameCompleted, maybeShowInterstitial, showRewardedAd } = useAds();

  const [size, setSize] = useState<CrosswordSize>('standard');
  const [puzzle, setPuzzle] = useState<CrosswordPuzzle>(() => generateCrossword('standard'));
  const [entries, setEntries] = useState<Record<string, string>>({});
  const [checkedWrong, setCheckedWrong] = useState<Set<string>>(() => new Set());
  const [selectedCell, setSelectedCell] = useState<{ r: number; c: number }>(() => {
    const first = puzzle.words[0];
    return first ? { r: first.row, c: first.col } : { r: 0, c: 0 };
  });
  const [direction, setDirection] = useState<Direction>(() => puzzle.words[0]?.direction ?? 'across');
  const [seconds, setSeconds] = useState(0);
  const [won, setWon] = useState(false);
  const [needHintsOpen, setNeedHintsOpen] = useState(false);
  const [dopamine, setDopamine] = useState<DopamineEvent | null>(null);
  const [flashMap, setFlashMap] = useState<Record<string, { delay: number; nonce: number }>>({});
  const solvedWordIdsRef = useRef<Set<string>>(new Set());
  const nonceRef = useRef(0);
  const [demoActive, setDemoActive] = useState(false);
  const registry = useViewRegistry();
  const latestPuzzle = useLatest(puzzle);

  const startedRef = useRef(false);

  useEffect(() => {
    if (!startedRef.current) {
      startedRef.current = true;
      recordGameStart('crossword');
    }
  }, [recordGameStart]);

  useEffect(() => {
    if (won || demoActive) return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [won, demoActive]);

  const startNew = (nextSize: CrosswordSize = size) => {
    const next = generateCrossword(nextSize);
    setSize(nextSize);
    setPuzzle(next);
    setEntries({});
    setCheckedWrong(new Set());
    const first = next.words[0];
    setSelectedCell(first ? { r: first.row, c: first.col } : { r: 0, c: 0 });
    setDirection(first?.direction ?? 'across');
    setSeconds(0);
    setWon(false);
    setFlashMap({});
    solvedWordIdsRef.current = new Set();
    recordGameStart('crossword');
  };

  const activeWord = useMemo(() => {
    const matching = puzzle.words.filter((w) => {
      const cells = getWordCells(w);
      return cells.some((cell) => cell.r === selectedCell.r && cell.c === selectedCell.c);
    });
    return matching.find((w) => w.direction === direction) ?? matching[0] ?? puzzle.words[0];
  }, [direction, puzzle.words, selectedCell]);

  const activeWordCellSet = useMemo(() => {
    const set = new Set<string>();
    if (!activeWord) return set;
    for (const cell of getWordCells(activeWord)) {
      set.add(`${cell.r},${cell.c}`);
    }
    return set;
  }, [activeWord]);

  const solvedWordsCount = useMemo(() => {
    return puzzle.words.filter((w) =>
      getWordCells(w).every((cell, i) => entries[`${cell.r},${cell.c}`] === w.word[i])
    ).length;
  }, [entries, puzzle.words]);

  const checkWin = (nextEntries: Record<string, string>) => {
    // Detect newly completed words for celebratory staggered tile wave!
    const newlySolved: PlacedWord[] = [];
    for (const w of puzzle.words) {
      if (solvedWordIdsRef.current.has(w.id)) continue;
      const isSolved = getWordCells(w).every(
        (cell, i) => nextEntries[`${cell.r},${cell.c}`] === w.word[i]
      );
      if (isSolved) {
        solvedWordIdsRef.current.add(w.id);
        newlySolved.push(w);
      }
    }

    if (newlySolved.length > 0) {
      nonceRef.current += 1;
      const nonce = nonceRef.current;
      const nextFlash: Record<string, { delay: number; nonce: number }> = {};
      newlySolved.forEach((w) => {
        getWordCells(w).forEach((cell, idx) => {
          nextFlash[`${cell.r},${cell.c}`] = { delay: idx * 60, nonce };
        });
      });
      setFlashMap(nextFlash);
      triggerHaptic('success');
      setDopamine({
        id: nonce,
        label: `${newlySolved[0].word} ✓ ${t('crosswordWordNice')}`,
        color: '#10B981',
      });
    }

    for (let r = 0; r < puzzle.rows; r++) {
      for (let c = 0; c < puzzle.cols; c++) {
        const expected = puzzle.grid[r][c];
        if (expected !== null && nextEntries[`${r},${c}`] !== expected) {
          return false;
        }
      }
    }
    // A demo never wins, records stats or pays out.
    if (demoActive) return false;
    setWon(true);
    triggerHaptic('success');
    const coins = size === 'big' ? 85 : size === 'standard' ? 60 : 45;
    recordGameWin('crossword', { timeSec: seconds, coins, xp: 50 });
    recordGameCompleted();
    return true;
  };

  const handleCellPress = (r: number, c: number) => {
    if (puzzle.grid[r][c] === null || won) return;
    triggerHaptic('light');

    const matching = puzzle.words.filter((w) =>
      getWordCells(w).some((cell) => cell.r === r && cell.c === c)
    );

    if (selectedCell.r === r && selectedCell.c === c && matching.length > 1) {
      setDirection((d) => (d === 'across' ? 'down' : 'across'));
      return;
    }

    setSelectedCell({ r, c });
    if (!matching.some((w) => w.direction === direction) && matching.length > 0) {
      setDirection(matching[0].direction);
    }
  };

  const handleKeyPress = (key: string) => {
    if (won || !activeWord) return;
    const cells = getWordCells(activeWord);
    const curIdx = cells.findIndex(
      (cell) => cell.r === selectedCell.r && cell.c === selectedCell.c
    );
    const cellKey = `${selectedCell.r},${selectedCell.c}`;

    if (key === 'DEL') {
      triggerHaptic('light');
      const nextEntries = { ...entries };
      if (nextEntries[cellKey]) {
        delete nextEntries[cellKey];
        setEntries(nextEntries);
      } else if (curIdx > 0) {
        const prevCell = cells[curIdx - 1];
        delete nextEntries[`${prevCell.r},${prevCell.c}`];
        setEntries(nextEntries);
        setSelectedCell(prevCell);
      }
      setCheckedWrong((prev) => {
        const copy = new Set(prev);
        copy.delete(cellKey);
        return copy;
      });
      return;
    }

    triggerHaptic('light');
    const nextEntries = { ...entries, [cellKey]: key };
    setEntries(nextEntries);
    setCheckedWrong((prev) => {
      const copy = new Set(prev);
      copy.delete(cellKey);
      return copy;
    });

    if (checkWin(nextEntries)) return;

    // Advance to next cell in active word
    if (curIdx !== -1 && curIdx < cells.length - 1) {
      const nextEmpty = cells.slice(curIdx + 1).find((cell) => !nextEntries[`${cell.r},${cell.c}`]);
      setSelectedCell(nextEmpty ?? cells[curIdx + 1]);
    }
  };

  const cycleWord = (delta: number) => {
    if (!activeWord || puzzle.words.length === 0) return;
    const idx = puzzle.words.findIndex((w) => w.id === activeWord.id);
    const nextIdx = (idx + delta + puzzle.words.length) % puzzle.words.length;
    const nextWord = puzzle.words[nextIdx];
    setSelectedCell({ r: nextWord.row, c: nextWord.col });
    setDirection(nextWord.direction);
    triggerHaptic('light');
  };

  const handleCheckWord = () => {
    if (!activeWord || won) return;
    const wrong = new Set(checkedWrong);
    for (const cell of getWordCells(activeWord)) {
      const k = `${cell.r},${cell.c}`;
      const val = entries[k];
      if (val && val !== puzzle.grid[cell.r][cell.c]) {
        wrong.add(k);
      }
    }
    setCheckedWrong(wrong);
    triggerHaptic(wrong.size > checkedWrong.size ? 'error' : 'light');
  };

  const handleRevealLetter = () => {
    if (won || demoActive) return;
    // Collect all unsolved cells across the crossword board
    const unsolvedCells: { r: number; c: number; letter: string }[] = [];
    for (let r = 0; r < puzzle.rows; r++) {
      for (let c = 0; c < puzzle.cols; c++) {
        const expected = puzzle.grid[r][c];
        if (expected !== null && entries[`${r},${c}`] !== expected) {
          unsolvedCells.push({ r, c, letter: expected });
        }
      }
    }
    if (unsolvedCells.length === 0) return;

    if (!consumeHint()) {
      setNeedHintsOpen(true);
      return;
    }

    const pick = pickRandom(unsolvedCells);
    const k = `${pick.r},${pick.c}`;
    const nextEntries = { ...entries, [k]: pick.letter };
    setEntries(nextEntries);
    setSelectedCell({ r: pick.r, c: pick.c });
    setCheckedWrong((prev) => {
      const copy = new Set(prev);
      copy.delete(k);
      return copy;
    });
    triggerHaptic('medium');
    checkWin(nextEntries);
  };

  const handleRevealWord = () => {
    if (won || demoActive) return;
    // Collect all unsolved words across the crossword puzzle
    const unsolvedWords = puzzle.words.filter((w) =>
      getWordCells(w).some((cell, idx) => entries[`${cell.r},${cell.c}`] !== w.word[idx])
    );
    if (unsolvedWords.length === 0) return;

    if (!consumeHint()) {
      setNeedHintsOpen(true);
      return;
    }

    const pick = pickRandom(unsolvedWords);
    const nextEntries = { ...entries };
    const nextWrong = new Set(checkedWrong);
    for (const cell of getWordCells(pick)) {
      const k = `${cell.r},${cell.c}`;
      nextEntries[k] = puzzle.grid[cell.r][cell.c]!;
      nextWrong.delete(k);
    }
    setEntries(nextEntries);
    setCheckedWrong(nextWrong);
    setSelectedCell({ r: pick.row, c: pick.col });
    setDirection(pick.direction);
    triggerHaptic('medium');
    checkWin(nextEntries);
  };

  const handleWatchHintsAd = async () => {
    setNeedHintsOpen(false);
    const ok = await showRewardedAd('Crossword +2 Hints');
    if (ok) {
      claimHintAdReward();
      triggerHaptic('success');
    }
  };

  const handlePlayAgain = async () => {
    await maybeShowInterstitial('game_complete', 'Crossword Next Grid');
    startNew(size);
  };

  const handleBackToHub = async () => {
    await maybeShowInterstitial('game_switch', 'Return to Hub');
    router.back();
  };

  // "Watch a demo": a fixed mini grid; pick a clue, type it, then a crossing word.
  // Typing goes through the normal key handler (latest render via keyPress).
  const keyPress = useStableCallback(handleKeyPress);
  const buildDemo = (): DemoScript | null => {
    const deal = crosswordDemoDeal();
    const plan = planCrosswordDemo(deal);
    if (plan.length < 2) return null;
    const [first, second] = plan;
    const saved = { puzzle, entries, checkedWrong, selectedCell, direction, won, flashMap };
    let savedSolved = new Set<string>();
    const TYPE_MS = 320;
    const onDeal = () => latestPuzzle.current === deal;
    const cellIds = (w: PlacedWord) => getWordCells(w).map((c) => `cell:${c.r},${c.c}`);
    const select = (w: PlacedWord, cell: { r: number; c: number }) => {
      triggerHaptic('light');
      setSelectedCell(cell);
      setDirection(w.direction);
    };
    const typeCells = (cells: { letter: string }[], delay: number) => {
      cells.forEach((cell, i) => {
        setTimeout(() => {
          if (onDeal()) keyPress(cell.letter);
        }, delay + i * TYPE_MS);
      });
    };
    const shared = second.word.word
      .split('')
      .find((_, i) => {
        const c = getWordCells(second.word)[i];
        return !second.cells.some((x) => x.r === c.r && x.c === c.c);
      });
    const label = (w: PlacedWord) => `${w.number} ${w.direction === 'across' ? 'Across' : 'Down'}`;
    const labelAr = (w: PlacedWord) => `${w.number} ${w.direction === 'across' ? 'أفقي' : 'عمودي'}`;

    return {
      setup: () => {
        savedSolved = new Set(solvedWordIdsRef.current);
        solvedWordIdsRef.current = new Set();
        setDemoActive(true);
        setPuzzle(deal);
        setEntries({});
        setCheckedWrong(new Set());
        setSelectedCell({ r: deal.words[0].row, c: deal.words[0].col });
        setDirection(deal.words[0].direction);
        setWon(false);
        setFlashMap({});
      },
      teardown: () => {
        solvedWordIdsRef.current = savedSolved;
        setPuzzle(saved.puzzle);
        setEntries(saved.entries);
        setCheckedWrong(saved.checkedWrong);
        setSelectedCell(saved.selectedCell);
        setDirection(saved.direction);
        setWon(saved.won);
        setFlashMap(saved.flashMap);
        setDemoActive(false);
      },
      steps: [
        {
          titleEn: 'The goal',
          titleAr: 'الهدف',
          textEn: 'Fill every white square with English words that match the clues, across and down. Solve them all to win.',
          textAr: 'املأ كل الخانات البيضاء بكلمات إنجليزية تطابق الأدلة، أفقياً وعمودياً. حلّها كلها لتفوز.',
          focus: () => registry.rect('grid'),
          readMs: 4000,
        },
        {
          titleEn: 'Pick a clue',
          titleAr: 'اختر دليلاً',
          textEn: `Tap a square to pick its word. ${label(first.word)} asks: "${first.word.clue}".`,
          textAr: `اضغط خانة لتختار كلمتها. الدليل ${labelAr(first.word)}: «${first.word.clue}».`,
          focus: () => registry.union([...cellIds(first.word), 'clue']),
          run: () => {
            if (onDeal()) select(first.word, { r: first.word.row, c: first.word.col });
          },
          afterMs: 900,
        },
        {
          titleEn: 'Type the answer',
          titleAr: 'اكتب الإجابة',
          textEn: `Type ${first.word.word} on the keyboard. The cursor moves along the word, and it flashes green when solved.`,
          textAr: `اكتب ${first.word.word} بلوحة المفاتيح. ينتقل المؤشر عبر الكلمة، وتومض بالأخضر عند حلّها.`,
          focus: () => registry.union(cellIds(first.word)),
          run: () => {
            if (!onDeal()) return;
            select(first.word, { r: first.word.row, c: first.word.col });
            typeCells(first.cells, 150);
          },
          afterMs: first.cells.length * TYPE_MS + 1300,
        },
        {
          titleEn: 'Use crossing letters',
          titleAr: 'استفد من التقاطعات',
          textEn: `${label(second.word)}, "${second.word.clue}", crosses ${first.word.word}. Its ${shared ?? ''} is already there, so type the rest: ${second.word.word}.`,
          textAr: `الدليل ${labelAr(second.word)} «${second.word.clue}» يتقاطع مع ${first.word.word}. الحرف ${shared ?? ''} موجود مسبقاً، فاكتب الباقي: ${second.word.word}.`,
          focus: () => registry.union(cellIds(second.word)),
          run: () => {
            if (!onDeal() || second.cells.length === 0) return;
            select(second.word, { r: second.cells[0].r, c: second.cells[0].c });
            typeCells(second.cells, 350);
          },
          afterMs: second.cells.length * TYPE_MS + 1500,
          readMs: 4600,
        },
        {
          titleEn: 'Check and hints',
          titleAr: 'التحقق والتلميحات',
          textEn: 'Check marks wrong letters in your word. Letter and Word each use one hint to reveal an answer.',
          textAr: 'زر تحقق يحدد الأحرف الخاطئة في كلمتك. وزرا كشف حرف وكشف كلمة يستخدم كل منهما تلميحاً واحداً.',
          focus: () => registry.rect('actions'),
        },
        {
          titleEn: 'Your turn',
          titleAr: 'دورك الآن',
          textEn: 'Start with the clues you are sure of. Every answer gives you letters for the words that cross it.',
          textAr: 'ابدأ بالأدلة التي تعرفها جيداً. كل إجابة تمنحك أحرفاً للكلمات التي تتقاطع معها.',
        },
      ],
    };
  };
  const demo = useGameDemo(buildDemo, crosswordSkin.accent);

  const maxBoardW = isLandscape ? Math.min(Math.floor(width * 0.45), 380) : Math.min(width - 24, 380);
  const maxBoardH = isLandscape ? Math.max(180, height - 74) : Math.min(310, Math.max(180, height - 380));
  const cellSize = Math.max(
    20,
    Math.floor(Math.min(maxBoardW / puzzle.cols, maxBoardH / puzzle.rows))
  );

  const isDarkSkin = crosswordSkin.id === 'cw_noir';

  const gridView = (
    <View style={[styles.gridWrap, isLandscape && { flex: 0, paddingVertical: 0 }]}>
      <View
        ref={registry.tag('grid')}
        collapsable={false}
        style={[
          styles.grid,
          {
            width: cellSize * puzzle.cols + 4,
            height: cellSize * puzzle.rows + 4,
            backgroundColor: crosswordSkin.blackSquare,
            borderColor: crosswordSkin.blackSquare,
          },
        ]}
      >
        {puzzle.grid.map((row, r) => (
          <View key={r} style={styles.gridRow}>
            {row.map((letter, c) => {
              if (letter === null) {
                return (
                  <View
                    key={c}
                    style={[
                      styles.blackCell,
                      {
                        width: cellSize,
                        height: cellSize,
                        backgroundColor: crosswordSkin.blackSquare,
                      },
                    ]}
                  />
                );
              }
              const k = `${r},${c}`;
              const isSelected = selectedCell.r === r && selectedCell.c === c;
              const isInWord = activeWordCellSet.has(k);
              const isWrong = checkedWrong.has(k);
              const num = puzzle.numbers[r][c];
              const userChar = entries[k] ?? '';

              const flash = flashMap[k];
              const bgColor = isWrong
                ? '#FEE2E2'
                : isSelected
                  ? crosswordSkin.selectedBg
                  : isInWord
                    ? crosswordSkin.inWordBg
                    : crosswordSkin.cellBg;
              const numColor = isSelected
                ? '#FFFFFF'
                : isDarkSkin
                  ? '#94A3B8'
                  : COLORS.textSecondary;
              const letterColor = isWrong
                ? COLORS.danger
                : isSelected
                  ? '#FFFFFF'
                  : crosswordSkin.letterColor;

              return (
                <AnimatedCrosswordCell
                  key={c}
                  cellSize={cellSize}
                  bgColor={bgColor}
                  flashDelayMs={flash ? flash.delay : null}
                  flashNonce={flash ? flash.nonce : 0}
                  num={num}
                  numColor={numColor}
                  userChar={userChar}
                  letterColor={letterColor}
                  onPress={() => handleCellPress(r, c)}
                  register={registry.tag(`cell:${r},${c}`)}
                />
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );

  const clueAndControls = (
    <View style={isLandscape ? styles.landscapeRight : undefined}>
      {isLandscape && (
        <View style={styles.topControlsLandscape}>
          <View style={styles.sizeRow}>
            {SIZES.map((s) => (
              <Pressable
                key={s}
                onPress={() => {
                  triggerHaptic('light');
                  startNew(s);
                }}
                style={[styles.sizePill, size === s && { backgroundColor: crosswordSkin.accent }]}
              >
                <Text style={[styles.sizeText, size === s && styles.sizeTextActive]}>{t(s)}</Text>
              </Pressable>
            ))}
          </View>
          <View style={[styles.metaRow, isRTL && styles.rowReverse]}>
            <Text style={[styles.metaText, isDarkSkin && { color: '#CBD5E1' }]}>
              {t('wordsSolved')}: {solvedWordsCount}/{puzzle.words.length}
            </Text>
            <Text style={[styles.metaText, isDarkSkin && { color: '#CBD5E1' }]}>
              {formatTime(seconds)}
            </Text>
          </View>
        </View>
      )}

      {/* Clue Banner */}
      {activeWord && (
        <View
          ref={registry.tag('clue')}
          collapsable={false}
          style={[
            styles.clueBar,
            isLandscape && { marginHorizontal: 0, marginBottom: 6, paddingVertical: 6 },
            {
              backgroundColor: crosswordSkin.clueBg,
              borderColor: crosswordSkin.clueBorder,
            },
          ]}
        >
          <Pressable onPress={() => cycleWord(-1)} style={styles.clueNavBtn} hitSlop={8}>
            <Ionicons name="chevron-back" size={20} color={crosswordSkin.accentDark} />
          </Pressable>
          <View style={styles.clueCenter}>
            <Text style={[styles.clueTag, { color: crosswordSkin.accentDark }]}>
              {activeWord.number} • {activeWord.direction === 'across' ? t('across') : t('down')}
            </Text>
            <Text
              style={[styles.clueText, { color: crosswordSkin.letterColor }]}
              numberOfLines={2}
            >
              {activeWord.clue}
            </Text>
          </View>
          <Pressable onPress={() => cycleWord(1)} style={styles.clueNavBtn} hitSlop={8}>
            <Ionicons name="chevron-forward" size={20} color={crosswordSkin.accentDark} />
          </Pressable>
        </View>
      )}

      {/* Action Buttons */}
      <View
        ref={registry.tag('actions')}
        collapsable={false}
        style={[
          styles.actionsRow,
          isLandscape && { paddingHorizontal: 0, marginBottom: 6 },
        ]}
      >
        <Pressable onPress={handleCheckWord} style={styles.actionPill}>
          <Ionicons name="checkmark-done" size={16} color={COLORS.text} />
          <Text style={styles.actionText}>{t('checkWord')}</Text>
        </Pressable>
        <Pressable onPress={handleRevealLetter} style={[styles.actionPill, styles.hintPill]}>
          <Ionicons name="bulb" size={16} color={COLORS.goldDark} />
          <Text style={[styles.actionText, { color: COLORS.goldDark }]}>{t('revealLetter')}</Text>
        </Pressable>
        <Pressable onPress={handleRevealWord} style={[styles.actionPill, styles.hintPill]}>
          <Ionicons name="sparkles" size={16} color={COLORS.goldDark} />
          <Text style={[styles.actionText, { color: COLORS.goldDark }]}>{t('revealWord')}</Text>
        </Pressable>
      </View>

      {/* On-Screen QWERTY Keyboard */}
      <View style={[styles.keyboard, isLandscape && { paddingHorizontal: 0, paddingBottom: 0 }]}>
        {KEYBOARD_ROWS.map((row, rowIdx) => (
          <View key={rowIdx} style={styles.keyRow}>
            {row.map((k) => {
              const isDel = k === 'DEL';
              return (
                <Pressable
                  key={k}
                  onPress={() => handleKeyPress(k)}
                  style={({ pressed }) => [
                    styles.keyBtn,
                    isLandscape && { height: 34 },
                    isDel && styles.delBtn,
                    pressed && { backgroundColor: COLORS.games.crossword.light },
                  ]}
                >
                  {isDel ? (
                    <Ionicons name="backspace" size={18} color={COLORS.text} />
                  ) : (
                    <Text style={styles.keyText}>{k}</Text>
                  )}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: crosswordSkin.screenBg }]}
      edges={['top', 'bottom', 'left', 'right']}
    >
      <GameBackground game="crossword" accent={crosswordSkin.accent} detail={crosswordSkin.blackSquare} baseColor={crosswordSkin.screenBg} />
      <GameHeader
        title={t('crossword')}
        tutorialGame="crossword"
        accentColor={crosswordSkin.accent}
        darkText={isDarkSkin}
        onNewGame={demo.running ? undefined : () => startNew(size)}
        onDemo={demo.running ? undefined : demo.start}
      />

      {isLandscape ? (
        <View style={styles.landscapeBody}>
          {gridView}
          {clueAndControls}
        </View>
      ) : (
        <>
          <View style={styles.topControls}>
            <View style={styles.sizeRow}>
              {SIZES.map((s) => (
                <Pressable
                  key={s}
                  onPress={() => {
                    triggerHaptic('light');
                    startNew(s);
                  }}
                  style={[
                    styles.sizePill,
                    size === s && { backgroundColor: crosswordSkin.accent },
                  ]}
                >
                  <Text style={[styles.sizeText, size === s && styles.sizeTextActive]}>
                    {t(s)}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View style={[styles.metaRow, isRTL && styles.rowReverse]}>
              <Text style={[styles.metaText, isDarkSkin && { color: '#CBD5E1' }]}>
                {t('wordsSolved')}: {solvedWordsCount}/{puzzle.words.length}
              </Text>
              <Text style={[styles.metaText, isDarkSkin && { color: '#CBD5E1' }]}>
                {formatTime(seconds)}
              </Text>
            </View>
          </View>

          {gridView}
          {clueAndControls}
        </>
      )}

      <DopamineBurst event={dopamine} />

      <NeedHintsModal
        visible={needHintsOpen}
        onClose={() => setNeedHintsOpen(false)}
        onWatchAd={handleWatchHintsAd}
      />

      <VictoryModal
        visible={won && !demoActive}
        title={t('crosswordSolved')}
        coinsEarned={size === 'big' ? 85 : size === 'standard' ? 60 : 45}
        accentColors={crosswordSkin.gradient}
        stats={[
          { label: t('wordsSolved'), value: String(puzzle.words.length) },
          { label: t('time'), value: formatTime(seconds) },
        ]}
        onPlayAgain={handlePlayAgain}
        onBackToHub={handleBackToHub}
      />

      {demo.overlay}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg, overflow: 'hidden' },
  rowReverse: { flexDirection: 'row-reverse' },

  landscapeBody: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingBottom: 8,
    gap: 16,
  },
  landscapeRight: {
    flex: 1,
    maxWidth: 420,
    justifyContent: 'center',
  },
  topControlsLandscape: {
    gap: 4,
    marginBottom: 6,
  },

  topControls: { paddingHorizontal: 14, gap: 6 },
  sizeRow: { flexDirection: 'row', gap: 8 },
  sizePill: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    ...SHADOWS.soft,
  },
  sizeText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  sizeTextActive: { color: '#FFFFFF', fontWeight: '800' },

  metaRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 },
  metaText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },

  gridWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
  },
  grid: {
    backgroundColor: '#1E293B',
    borderWidth: 2,
    borderColor: '#1E293B',
    borderRadius: 8,
    overflow: 'hidden',
    ...SHADOWS.card,
  },
  gridRow: { flexDirection: 'row' },
  blackCell: {
    backgroundColor: '#1E293B',
  },
  cell: {
    backgroundColor: '#FFFFFF',
    borderWidth: 0.5,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellNum: {
    position: 'absolute',
    top: 1,
    left: 2,
    fontSize: 8,
    fontWeight: '800',
    color: COLORS.textSecondary,
  },
  cellLetter: {
    fontWeight: '900',
    color: COLORS.text,
  },

  clueBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 12,
    marginBottom: 8,
    backgroundColor: COLORS.games.crossword.light,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  clueNavBtn: { padding: 6 },
  clueCenter: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  clueTag: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.games.crossword.dark,
    textTransform: 'uppercase',
  },
  clueText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'center',
    marginTop: 2,
  },

  actionsRow: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    marginBottom: 8,
    gap: 8,
  },
  actionPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: COLORS.surface,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    ...SHADOWS.soft,
  },
  hintPill: { backgroundColor: COLORS.goldLight },
  actionText: { fontSize: 12, fontWeight: '800', color: COLORS.text },

  keyboard: {
    paddingHorizontal: 6,
    paddingBottom: 8,
    gap: 6,
  },
  keyRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 4,
  },
  keyBtn: {
    flex: 1,
    maxWidth: 36,
    height: 40,
    backgroundColor: COLORS.surface,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.soft,
  },
  delBtn: {
    maxWidth: 48,
    backgroundColor: COLORS.surfaceMuted,
  },
  keyText: { fontSize: 15, fontWeight: '800', color: COLORS.text },
});
