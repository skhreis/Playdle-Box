import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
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
import { DopamineBurst, DopamineEvent } from '../../components/DopamineBurst';
import { DemoScript, DemoStep, useGameDemo, useViewRegistry } from '../../components/GameDemo';
import { planSudokuDemo, sudokuDemoDeal, unitCells } from '../../games/sudoku/demo';
import {
  generateSudoku,
  getRowColBox,
  SudokuDifficulty,
  SudokuPuzzle,
} from '../../games/sudoku/generator';
import { COLORS, RADIUS, SHADOWS } from '../../theme';

interface UndoEntry {
  board: number[];
  notes: number[][];
}

const DIFFICULTIES: SudokuDifficulty[] = ['easy', 'medium', 'hard', 'expert'];

const SUDOKU_REWARD_COINS: Record<SudokuDifficulty, number> = {
  easy: 45,
  medium: 55,
  hard: 70,
  expert: 90,
};

export default function SudokuScreen() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const { t, isRTL } = useLanguage();
  const {
    sudokuSkin,
    recordGameStart,
    recordGameWin,
    incrementQuestProgress,
    triggerHaptic,
  } = usePlayer();
  const { recordGameCompleted, maybeShowInterstitial, showRewardedAd } = useAds();

  const [difficulty, setDifficulty] = useState<SudokuDifficulty>('easy');
  const [puzzleData, setPuzzleData] = useState<SudokuPuzzle>(() => generateSudoku('easy'));
  const [board, setBoard] = useState<number[]>(() => [...puzzleData.puzzle]);
  const [notes, setNotes] = useState<number[][]>(() => Array.from({ length: 81 }, () => []));
  const [history, setHistory] = useState<UndoEntry[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [notesMode, setNotesMode] = useState(false);
  const [mistakes, setMistakes] = useState(0);
  const [maxMistakes, setMaxMistakes] = useState(3);
  const [seconds, setSeconds] = useState(0);
  const [won, setWon] = useState(false);
  const [lost, setLost] = useState(false);
  const [dopamine, setDopamine] = useState<DopamineEvent | null>(null);

  const startedRef = useRef(false);
  const registry = useViewRegistry();

  // Latest state for the demo (built and run from callbacks, after renders).
  const latest = useRef({
    difficulty,
    puzzleData,
    board,
    notes,
    history,
    selected,
    notesMode,
    mistakes,
    maxMistakes,
    won,
    lost,
  });
  const enterRef = useRef<(idx: number, num: number) => void>(() => {});
  useEffect(() => {
    latest.current = {
      difficulty,
      puzzleData,
      board,
      notes,
      history,
      selected,
      notesMode,
      mistakes,
      maxMistakes,
      won,
      lost,
    };
  });

  // "Watch a demo": a fixed easy puzzle whose first certain cells fill themselves.
  const buildDemo = useCallback((): DemoScript | null => {
    const deal = sudokuDemoDeal();
    const plan = planSudokuDemo(deal);
    if (plan.length === 0) return null;
    const saved = latest.current;
    const unitAr = { row: 'الصف', col: 'العمود', box: 'المربع' };

    const moveSteps: DemoStep[] = plan.map((m) => {
      const r = Math.floor(m.cell / 9) + 1;
      const c = (m.cell % 9) + 1;
      const v = m.value;
      const step: DemoStep =
        m.reason === 'last'
          ? {
              titleEn: 'Last empty cell',
              titleAr: 'آخر خانة فارغة',
              textEn:
                m.unit === 'box'
                  ? `This box has one empty cell left, and the only digit it is missing is ${v}. So ${v} goes here.`
                  : `${m.unit === 'row' ? 'Row' : 'Column'} ${m.unit === 'row' ? r : c} has one empty cell left, and the only digit it is missing is ${v}. So ${v} goes here.`,
              textAr:
                m.unit === 'box'
                  ? `بقيت في هذا المربع خانة فارغة واحدة، والرقم الوحيد الناقص فيه هو ${v}. إذن مكانه هنا.`
                  : `بقيت في ${unitAr[m.unit ?? 'row']} ${m.unit === 'row' ? r : c} خانة فارغة واحدة، والرقم الوحيد الناقص فيه هو ${v}. إذن مكانه هنا.`,
              focus: () => registry.union(unitCells(m.unit ?? 'row', m.cell).map((i) => `c${i}`)),
            }
          : {
              titleEn: 'Only one fits',
              titleAr: 'رقم واحد يناسب',
              textEn: `Row ${r}, column ${c} and this box already hold every digit except ${v}. Nothing else can go here, so it's ${v}.`,
              textAr: `الصف ${r} والعمود ${c} وهذا المربع تحتوي كل الأرقام عدا ${v}. لا شيء غيره يصلح هنا، إذن هو ${v}.`,
              focus: () => registry.rect(`c${m.cell}`),
            };
      return {
        ...step,
        run: () => {
          const s = latest.current;
          if (s.board[m.cell] !== 0 || s.puzzleData.solution[m.cell] !== v) return;
          setSelected(m.cell);
          enterRef.current(m.cell, v);
        },
        afterMs: 1300,
      };
    });

    return {
      setup: () => {
        setDifficulty('easy');
        setPuzzleData(deal);
        setBoard([...deal.puzzle]);
        setNotes(Array.from({ length: 81 }, () => []));
        setHistory([]);
        setSelected(null);
        setNotesMode(false);
        setMistakes(0);
        setMaxMistakes(3);
        setWon(false);
        setLost(false);
      },
      teardown: () => {
        setDifficulty(saved.difficulty);
        setPuzzleData(saved.puzzleData);
        setBoard(saved.board);
        setNotes(saved.notes);
        setHistory(saved.history);
        setSelected(saved.selected);
        setNotesMode(saved.notesMode);
        setMistakes(saved.mistakes);
        setMaxMistakes(saved.maxMistakes);
        setWon(saved.won);
        setLost(saved.lost);
      },
      steps: [
        {
          titleEn: 'The goal',
          titleAr: 'الهدف',
          textEn: 'Fill every row, column and 3×3 box with 1 to 9, each digit once. Three wrong digits end the puzzle, so only enter what is certain.',
          textAr: 'املأ كل صف وعمود ومربع 3×3 بالأرقام من 1 إلى 9 دون تكرار. ثلاثة أخطاء تنهي اللغز، فلا تُدخل إلا رقماً متأكداً منه.',
          focus: () => registry.rect('grid'),
          readMs: 4600,
        },
        ...moveSteps,
        {
          titleEn: 'Use notes',
          titleAr: 'استخدم الملاحظات',
          textEn: 'No sure cell? Turn on Notes to pencil in the digits each cell could be. When a cell has one note left, that is its answer.',
          textAr: 'لا توجد خانة مؤكدة؟ فعّل الملاحظات لتدوين الأرقام المحتملة لكل خانة. حين تبقى ملاحظة واحدة في خانة، فهي جوابها.',
          focus: () => registry.rect('tools'),
        },
        {
          titleEn: 'Your turn',
          titleAr: 'دورك الآن',
          textEn: 'Look for rows, columns and boxes that are almost full first. Each certain digit makes the next one easier. Good luck!',
          textAr: 'ابدأ بالصفوف والأعمدة والمربعات شبه الممتلئة. كل رقم مؤكد يسهّل الرقم التالي. بالتوفيق!',
        },
      ],
    };
  }, [registry]);

  const demo = useGameDemo(buildDemo, sudokuSkin.accent);
  const demoRunning = demo.running;

  useEffect(() => {
    if (!startedRef.current) {
      startedRef.current = true;
      recordGameStart('sudoku');
    }
  }, [recordGameStart]);

  useEffect(() => {
    if (won || lost || demoRunning) return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [won, lost, demoRunning]);

  const startNew = (diff: SudokuDifficulty = difficulty) => {
    const next = generateSudoku(diff);
    setDifficulty(diff);
    setPuzzleData(next);
    setBoard([...next.puzzle]);
    setNotes(Array.from({ length: 81 }, () => []));
    setHistory([]);
    setSelected(null);
    setNotesMode(false);
    setMistakes(0);
    setMaxMistakes(3);
    setSeconds(0);
    setWon(false);
    setLost(false);
    recordGameStart('sudoku');
  };

  const remainingCounts = useMemo(() => {
    const counts = new Array(10).fill(9);
    for (let i = 0; i < 81; i++) {
      const v = board[i];
      if (v >= 1 && v <= 9 && v === puzzleData.solution[i]) {
        counts[v] = Math.max(0, counts[v] - 1);
      }
    }
    return counts;
  }, [board, puzzleData.solution]);

  const checkSolved = (nextBoard: number[], placedIdx?: number) => {
    let allSolved = true;
    for (let i = 0; i < 81; i++) {
      if (nextBoard[i] !== puzzleData.solution[i]) {
        allSolved = false;
        break;
      }
    }

    if (!allSolved && placedIdx !== undefined) {
      const { row, col, box } = getRowColBox(placedIdx);
      const rowDone = Array.from({ length: 9 }, (_, c) => row * 9 + c).every(
        (i) => nextBoard[i] === puzzleData.solution[i]
      );
      const colDone = Array.from({ length: 9 }, (_, r) => r * 9 + col).every(
        (i) => nextBoard[i] === puzzleData.solution[i]
      );
      const boxR = Math.floor(box / 3) * 3;
      const boxC = (box % 3) * 3;
      const boxCells: number[] = [];
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          boxCells.push((boxR + r) * 9 + (boxC + c));
        }
      }
      const boxDone = boxCells.every((i) => nextBoard[i] === puzzleData.solution[i]);

      if (boxDone || rowDone || colDone) {
        triggerHaptic('success');
        const label = boxDone
          ? t('sudokuBoxCleared')
          : rowDone
            ? t('sudokuRowComplete')
            : t('sudokuColComplete');
        setDopamine((prev) => ({
          id: (prev?.id ?? 0) + 1,
          label,
          color: sudokuSkin.accent,
        }));
      }
    }

    if (!allSolved) return false;
    // A demo never counts as a solve.
    if (demoRunning) return true;
    setWon(true);
    triggerHaptic('success');
    recordGameWin('sudoku', {
      timeSec: seconds,
      coins: SUDOKU_REWARD_COINS[difficulty],
      xp: 50,
    });
    recordGameCompleted();
    return true;
  };

  // Given cells and correctly filled cells are locked
  const isLockedCell = (idx: number) =>
    puzzleData.puzzle[idx] !== 0 || board[idx] === puzzleData.solution[idx];

  const enterValue = (idx: number, num: number) => {
    if (won || lost) return;
    if (isLockedCell(idx)) return;

    setHistory((h) => [
      ...h.slice(-20),
      { board: [...board], notes: notes.map((n) => [...n]) },
    ]);

    if (notesMode) {
      const cur = notes[idx];
      const updated = cur.includes(num) ? cur.filter((x) => x !== num) : [...cur, num].sort();
      const nextNotes = notes.map((n, j) => (j === idx ? updated : n));
      setNotes(nextNotes);
      triggerHaptic('light');
      return;
    }

    const nextBoard = [...board];
    nextBoard[idx] = num;
    setBoard(nextBoard);

    const isCorrect = num === puzzleData.solution[idx];
    if (isCorrect) {
      // Auto-clear matching notes in same row/col/box
      const { row, col, box } = getRowColBox(idx);
      const nextNotes = notes.map((cellNotes, j) => {
        if (j === idx) return [];
        const peer = getRowColBox(j);
        if (peer.row === row || peer.col === col || peer.box === box) {
          return cellNotes.filter((n) => n !== num);
        }
        return cellNotes;
      });
      setNotes(nextNotes);
      if (!demoRunning) incrementQuestProgress('sudoku_cells', 1);
      triggerHaptic('light');
      checkSolved(nextBoard, idx);
    } else {
      const nextMistakes = mistakes + 1;
      setMistakes(nextMistakes);
      triggerHaptic('error');
      if (nextMistakes >= maxMistakes) {
        setLost(true);
      }
    }
  };


  const handleNumberPress = (num: number) => {
    if (selected === null) return;
    enterValue(selected, num);
  };

  useEffect(() => {
    enterRef.current = enterValue;
  });

  const handleErase = () => {
    if (selected === null || won || lost) return;
    if (isLockedCell(selected)) return;
    setHistory((h) => [
      ...h.slice(-20),
      { board: [...board], notes: notes.map((n) => [...n]) },
    ]);
    const nextBoard = [...board];
    nextBoard[selected] = 0;
    setBoard(nextBoard);
    const nextNotes = notes.map((n, idx) => (idx === selected ? [] : n));
    setNotes(nextNotes);
    triggerHaptic('light');
  };

  const handleUndo = () => {
    if (history.length === 0 || won || lost) return;
    const prev = history[history.length - 1];
    setBoard(prev.board);
    setNotes(prev.notes);
    setHistory((h) => h.slice(0, -1));
    triggerHaptic('light');
  };

  const handleRevive = async () => {
    const ok = await showRewardedAd('Sudoku Continue (+2 Lives)');
    if (ok) {
      setMaxMistakes((m) => m + 2);
      setLost(false);
      // Clear every wrong entry on the board
      setBoard((prev) =>
        prev.map((v, i) => (v !== 0 && v !== puzzleData.solution[i] ? 0 : v))
      );
      triggerHaptic('success');
    }
  };

  const handlePlayAgain = async () => {
    await maybeShowInterstitial('game_complete', 'Sudoku Next Puzzle');
    startNew(difficulty);
  };

  const handleBackToHub = async () => {
    await maybeShowInterstitial('game_switch', 'Return to Hub');
    router.back();
  };

  const gridSize = isLandscape
    ? Math.min(height - 72, Math.floor(width * 0.48), 420)
    : Math.min(width - 24, height - 310, 400);
  const cellSize = Math.max(24, Math.floor(gridSize / 9));
  const exactGridSize = cellSize * 9;

  const selectedMeta = selected !== null ? getRowColBox(selected) : null;
  const selectedVal = selected !== null ? board[selected] : 0;
  const isDarkSkin = sudokuSkin.id === 'sud_obsidian';

  const gridElement = (
    <View style={isLandscape ? styles.gridOuterLandscape : styles.gridOuter}>
      <View
        ref={registry.tag('grid')}
        collapsable={false}
        style={[
          styles.grid,
          {
            width: exactGridSize + 4,
            height: exactGridSize + 4,
            borderColor: sudokuSkin.gridBorder,
            backgroundColor: sudokuSkin.cellBg,
          },
        ]}
      >
        {Array.from({ length: 9 }, (_, r) => (
          <View key={r} style={styles.gridRow}>
            {Array.from({ length: 9 }, (_, c) => {
              const idx = r * 9 + c;
              const val = board[idx];
              const isGiven = puzzleData.puzzle[idx] !== 0;
              const isWrong = val !== 0 && !isGiven && val !== puzzleData.solution[idx];
              const isSel = selected === idx;
              const meta = getRowColBox(idx);
              const isPeer =
                selectedMeta !== null &&
                !isSel &&
                (meta.row === selectedMeta.row ||
                  meta.col === selectedMeta.col ||
                  meta.box === selectedMeta.box);
              const isSameNum = selectedVal !== 0 && val === selectedVal && !isSel;

              return (
                <Pressable
                  key={c}
                  ref={registry.tag(`c${idx}`)}
                  onPress={() => {
                    setSelected(idx);
                    triggerHaptic('light');
                  }}
                  style={[
                    styles.cell,
                    { width: cellSize, height: cellSize, backgroundColor: sudokuSkin.cellBg },
                    c % 3 === 2 &&
                      c !== 8 && { borderRightWidth: 2, borderRightColor: sudokuSkin.gridBorder },
                    r % 3 === 2 &&
                      r !== 8 && { borderBottomWidth: 2, borderBottomColor: sudokuSkin.gridBorder },
                    isPeer && { backgroundColor: sudokuSkin.peerBg },
                    isSameNum && { backgroundColor: sudokuSkin.sameNumBg },
                    isSel && { backgroundColor: sudokuSkin.selectedBg },
                    isWrong && styles.wrongCell,
                  ]}
                >
                  {val !== 0 ? (
                    <Text
                      style={[
                        styles.cellText,
                        {
                          fontSize: Math.max(14, Math.round(cellSize * 0.54)),
                          color: isGiven ? sudokuSkin.givenText : sudokuSkin.userText,
                        },
                        isWrong && styles.wrongText,
                        isSel && !isWrong && styles.selectedText,
                      ]}
                    >
                      {val}
                    </Text>
                  ) : notes[idx].length > 0 ? (
                    <View style={styles.notesGrid}>
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                        <Text key={n} style={styles.noteChar}>
                          {notes[idx].includes(n) ? n : ''}
                        </Text>
                      ))}
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );

  const iconSize = isLandscape ? 18 : 20;

  const difficultyRow = (
    <View style={[styles.diffRow, isLandscape && { paddingHorizontal: 0 }]}>
      {DIFFICULTIES.map((d) => (
        <Pressable
          key={d}
          onPress={() => {
            triggerHaptic('light');
            startNew(d);
          }}
          style={[styles.diffPill, difficulty === d && { backgroundColor: sudokuSkin.accent }]}
        >
          <Text style={[styles.diffText, difficulty === d && styles.diffTextActive]}>{t(d)}</Text>
        </Pressable>
      ))}
    </View>
  );

  const statusRow = (
    <View
      style={[styles.statusRow, isRTL && styles.rowReverse, isLandscape && { paddingHorizontal: 4 }]}
    >
      <View style={styles.statusItem}>
        <Ionicons
          name="time-outline"
          size={15}
          color={isDarkSkin ? '#CBD5E1' : COLORS.textSecondary}
        />
        <Text style={[styles.statusText, isDarkSkin && { color: '#CBD5E1' }]}>
          {formatTime(seconds)}
        </Text>
      </View>
      <View style={styles.statusItem}>
        <Ionicons
          name="heart"
          size={15}
          color={mistakes >= maxMistakes - 1 ? COLORS.danger : COLORS.games.hearts.primary}
        />
        <Text style={[styles.statusText, isDarkSkin && { color: '#CBD5E1' }]}>
          {t('mistakes')}: {mistakes}/{maxMistakes}
        </Text>
      </View>
    </View>
  );

  const toolsRow = (
    <View
      ref={registry.tag('tools')}
      collapsable={false}
      style={[styles.toolsRow, isLandscape && { paddingHorizontal: 0, marginVertical: 6 }]}
    >
      <Pressable
        onPress={handleUndo}
        disabled={history.length === 0}
        style={[styles.toolBtn, history.length === 0 && { opacity: 0.4 }]}
      >
        <Ionicons name="arrow-undo" size={iconSize} color={COLORS.text} />
        <Text style={styles.toolLabel}>{t('undo')}</Text>
      </Pressable>

      <Pressable onPress={handleErase} style={styles.toolBtn}>
        <Ionicons name="backspace-outline" size={iconSize} color={COLORS.text} />
        <Text style={styles.toolLabel}>{t('erase')}</Text>
      </Pressable>

      <Pressable
        onPress={() => {
          setNotesMode((m) => !m);
          triggerHaptic('light');
        }}
        style={[styles.toolBtn, notesMode && styles.toolBtnActive]}
      >
        <Ionicons name="pencil" size={iconSize} color={notesMode ? COLORS.primary : COLORS.text} />
        <Text style={[styles.toolLabel, notesMode && { color: COLORS.primary }]}>
          {notesMode ? t('notesOn') : t('notesOff')}
        </Text>
      </Pressable>
    </View>
  );

  const renderNumButton = (n: number) => {
    const left = remainingCounts[n];
    const done = left === 0;
    return (
      <Pressable
        key={n}
        onPress={() => handleNumberPress(n)}
        style={({ pressed }) => [
          styles.numBtn,
          isLandscape && styles.numBtnLandscape,
          done && styles.numBtnDone,
          pressed && { transform: [{ scale: 0.94 }] },
        ]}
      >
        <Text style={[styles.numText, { color: sudokuSkin.accent }, done && styles.numTextDone]}>
          {n}
        </Text>
        <Text style={styles.numCount}>{left}</Text>
      </Pressable>
    );
  };

  // Number pad: 3x3 grid in landscape, 1x9 row in portrait
  const numPad = isLandscape ? (
    <View style={styles.numGrid3x3}>
      {[
        [1, 2, 3],
        [4, 5, 6],
        [7, 8, 9],
      ].map((row, rIdx) => (
        <View key={rIdx} style={styles.numGridRow}>
          {row.map(renderNumButton)}
        </View>
      ))}
    </View>
  ) : (
    <View style={styles.numPad}>{[1, 2, 3, 4, 5, 6, 7, 8, 9].map(renderNumButton)}</View>
  );

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: sudokuSkin.screenBg }]}
      edges={['top', 'bottom', 'left', 'right']}
    >
      <GameBackground game="sudoku" accent={sudokuSkin.accent} detail={sudokuSkin.gridBorder} baseColor={sudokuSkin.screenBg} />
      <GameHeader
        title={t('sudoku')}
        tutorialGame="sudoku"
        accentColor={sudokuSkin.accent}
        darkText={isDarkSkin}
        showHints={false}
        onNewGame={demoRunning ? undefined : () => startNew(difficulty)}
        onDemo={demoRunning ? undefined : demo.start}
      />

      {isLandscape ? (
        <View style={styles.landscapeBody}>
          {gridElement}
          <View style={styles.landscapeSide}>
            {difficultyRow}
            {statusRow}
            {toolsRow}
            {numPad}
          </View>
        </View>
      ) : (
        <>
          {/* Portrait: difficulty & status above the grid, tools & number pad below */}
          {difficultyRow}
          {statusRow}
          {gridElement}
          {toolsRow}
          {numPad}
        </>
      )}

      {/* Out of Lives / Revive Modal */}
      <Modal visible={lost && !demoRunning} transparent animationType="fade" statusBarTranslucent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.loseIcon}>
              <Ionicons name="heart-dislike" size={38} color={COLORS.danger} />
            </View>
            <Text style={styles.modalTitle}>{t('loseTitle')}</Text>
            <Text style={styles.modalSub}>{t('loseSubtitle')}</Text>

            <Pressable onPress={handleRevive} style={styles.reviveBtn}>
              <Ionicons name="play-circle" size={20} color="#FFFFFF" />
              <Text style={styles.reviveBtnText}>{t('reviveWithAd')}</Text>
            </Pressable>

            <Pressable onPress={() => startNew(difficulty)} style={styles.retryBtn}>
              <Text style={styles.retryBtnText}>{t('newGame')}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <DopamineBurst event={dopamine} />

      <VictoryModal
        visible={won && !demoRunning}
        title={t('sudokuSolved')}
        coinsEarned={SUDOKU_REWARD_COINS[difficulty]}
        accentColors={sudokuSkin.gradient}
        stats={[
          { label: t('difficulty'), value: t(difficulty) },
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
    paddingBottom: 10,
    gap: 18,
  },
  landscapeSide: {
    flex: 1,
    maxWidth: 340,
    justifyContent: 'center',
    gap: 6,
  },
  numGrid3x3: {
    gap: 6,
  },
  numGridRow: {
    flexDirection: 'row',
    gap: 6,
  },
  numBtnLandscape: {
    paddingVertical: 8,
  },

  diffRow: {
    flexDirection: 'row',
    paddingHorizontal: 14,
    gap: 8,
    marginBottom: 8,
  },
  diffPill: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    ...SHADOWS.soft,
  },
  diffText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  diffTextActive: { color: '#FFFFFF', fontWeight: '800' },

  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    marginBottom: 8,
  },
  statusItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  statusText: { fontSize: 13, fontWeight: '700', color: COLORS.textSecondary },

  gridOuter: { alignItems: 'center', justifyContent: 'center', flex: 1 },
  // Sized by the grid in landscape (no flex: on web, flex 0 collapses the box to zero width)
  gridOuterLandscape: { alignItems: 'center', justifyContent: 'center' },
  grid: {
    backgroundColor: COLORS.surface,
    borderWidth: 2,
    borderColor: COLORS.text,
    borderRadius: 8,
    overflow: 'hidden',
    ...SHADOWS.card,
  },
  gridRow: { flexDirection: 'row' },
  cell: {
    borderRightWidth: 0.5,
    borderBottomWidth: 0.5,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  wrongCell: { backgroundColor: '#FEE2E2' },

  cellText: { fontSize: 20, fontWeight: '800' },
  wrongText: { color: COLORS.danger },
  selectedText: { color: '#FFFFFF' },

  notesGrid: {
    width: '100%',
    height: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: 1,
  },
  noteChar: {
    width: '33.33%',
    height: '33.33%',
    fontSize: 8,
    textAlign: 'center',
    color: COLORS.textSecondary,
    fontWeight: '700',
  },

  toolsRow: {
    flexDirection: 'row',
    paddingHorizontal: 14,
    gap: 8,
    marginVertical: 10,
  },
  toolBtn: {
    flex: 1,
    backgroundColor: COLORS.surface,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    gap: 3,
    ...SHADOWS.soft,
  },
  toolBtnActive: {
    backgroundColor: COLORS.primaryLight,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
  },
  toolLabel: { fontSize: 11, fontWeight: '700', color: COLORS.text },

  numPad: {
    flexDirection: 'row',
    paddingHorizontal: 10,
    paddingBottom: 12,
    gap: 5,
  },
  numBtn: {
    flex: 1,
    backgroundColor: COLORS.surface,
    paddingVertical: 10,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    ...SHADOWS.soft,
  },
  numBtnDone: { opacity: 0.35 },
  numText: { fontSize: 20, fontWeight: '900', color: COLORS.games.sudoku.primary },
  numTextDone: { color: COLORS.textMuted },
  numCount: { fontSize: 9, fontWeight: '700', color: COLORS.textMuted },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: 24,
    alignItems: 'center',
    ...SHADOWS.card,
  },
  loseIcon: {
    width: 68,
    height: 68,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.dangerLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  modalTitle: { fontSize: 22, fontWeight: '900', color: COLORS.text },
  modalSub: { fontSize: 14, color: COLORS.textSecondary, marginTop: 4, marginBottom: 20, textAlign: 'center' },
  reviveBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.games.sudoku.primary,
    paddingVertical: 14,
    borderRadius: RADIUS.md,
  },
  reviveBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  retryBtn: { marginTop: 12, paddingVertical: 8 },
  retryBtnText: { fontSize: 14, fontWeight: '700', color: COLORS.textSecondary },
});
