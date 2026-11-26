import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useLanguage } from '../../context/LanguageContext';
import { usePlayer } from '../../context/PlayerContext';
import { useAds } from '../../context/AdContext';
import { formatTime, GameHeader } from '../../components/GameHeader';
import { VictoryModal } from '../../components/VictoryModal';
import { DopamineBurst, DopamineEvent } from '../../components/DopamineBurst';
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

export default function SudokuScreen() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const { t, isRTL, language } = useLanguage();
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

  useEffect(() => {
    if (!startedRef.current) {
      startedRef.current = true;
      recordGameStart('sudoku');
    }
  }, [recordGameStart]);

  useEffect(() => {
    if (won || lost) return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [won, lost]);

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
          ? language === 'ar'
            ? 'اكتمل المربع 3×3! 🎯'
            : '3×3 Box Cleared! 🎯'
          : rowDone
            ? language === 'ar'
              ? 'اكتمل الصف! ✨'
              : 'Row Complete! ✨'
            : language === 'ar'
              ? 'اكتمل العمود! ✨'
              : 'Column Complete! ✨';
        setDopamine((prev) => ({
          id: (prev?.id ?? 0) + 1,
          label,
          color: sudokuSkin.accent,
        }));
      }
    }

    if (!allSolved) return false;
    setWon(true);
    triggerHaptic('success');
    const rewardCoins =
      difficulty === 'expert' ? 90 : difficulty === 'hard' ? 70 : difficulty === 'medium' ? 55 : 45;
    recordGameWin('sudoku', {
      timeSec: seconds,
      coins: rewardCoins,
      xp: 50,
    });
    recordGameCompleted();
    return true;
  };

  const handleNumberPress = (num: number) => {
    if (selected === null || won || lost) return;
    if (puzzleData.puzzle[selected] !== 0) return;

    setHistory((h) => [
      ...h.slice(-20),
      { board: [...board], notes: notes.map((n) => [...n]) },
    ]);

    if (notesMode) {
      const cur = notes[selected];
      const updated = cur.includes(num) ? cur.filter((x) => x !== num) : [...cur, num].sort();
      const nextNotes = notes.map((n, idx) => (idx === selected ? updated : n));
      setNotes(nextNotes);
      triggerHaptic('light');
      return;
    }

    const nextBoard = [...board];
    nextBoard[selected] = num;
    setBoard(nextBoard);

    const isCorrect = num === puzzleData.solution[selected];
    if (isCorrect) {
      // Auto-clear matching notes in same row/col/box
      const { row, col, box } = getRowColBox(selected);
      const nextNotes = notes.map((cellNotes, idx) => {
        if (idx === selected) return [];
        const peer = getRowColBox(idx);
        if (peer.row === row || peer.col === col || peer.box === box) {
          return cellNotes.filter((n) => n !== num);
        }
        return cellNotes;
      });
      setNotes(nextNotes);
      incrementQuestProgress('sudoku_cells', 1);
      triggerHaptic('light');
      checkSolved(nextBoard, selected);
    } else {
      const nextMistakes = mistakes + 1;
      setMistakes(nextMistakes);
      triggerHaptic('error');
      if (nextMistakes >= maxMistakes) {
        setLost(true);
      }
    }
  };

  const handleErase = () => {
    if (selected === null || won || lost) return;
    if (puzzleData.puzzle[selected] !== 0) return;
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
      // Clear wrong entry on selected cell if any
      if (selected !== null && board[selected] !== puzzleData.solution[selected]) {
        const nextBoard = [...board];
        nextBoard[selected] = 0;
        setBoard(nextBoard);
      }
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
    <View style={[styles.gridOuter, isLandscape && { flex: 0 }]}>
      <View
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

  const controlsElement = (
    <View style={isLandscape ? styles.landscapeSide : undefined}>
      {/* Difficulty Selector */}
      <View style={[styles.diffRow, isLandscape && { paddingHorizontal: 0 }]}>
        {DIFFICULTIES.map((d) => (
          <Pressable
            key={d}
            onPress={() => {
              triggerHaptic('light');
              startNew(d);
            }}
            style={[
              styles.diffPill,
              difficulty === d && { backgroundColor: sudokuSkin.accent },
            ]}
          >
            <Text style={[styles.diffText, difficulty === d && styles.diffTextActive]}>
              {t(d)}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* Status Bar */}
      <View
        style={[
          styles.statusRow,
          isRTL && styles.rowReverse,
          isLandscape && { paddingHorizontal: 4 },
        ]}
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

      {/* Tool Row */}
      <View style={[styles.toolsRow, isLandscape && { paddingHorizontal: 0, marginVertical: 6 }]}>
        <Pressable
          onPress={handleUndo}
          disabled={history.length === 0}
          style={[styles.toolBtn, history.length === 0 && { opacity: 0.4 }]}
        >
          <Ionicons name="arrow-undo" size={18} color={COLORS.text} />
          <Text style={styles.toolLabel}>{t('undo')}</Text>
        </Pressable>

        <Pressable onPress={handleErase} style={styles.toolBtn}>
          <Ionicons name="backspace-outline" size={18} color={COLORS.text} />
          <Text style={styles.toolLabel}>{t('erase')}</Text>
        </Pressable>

        <Pressable
          onPress={() => {
            setNotesMode((m) => !m);
            triggerHaptic('light');
          }}
          style={[styles.toolBtn, notesMode && styles.toolBtnActive]}
        >
          <Ionicons
            name="pencil"
            size={18}
            color={notesMode ? COLORS.primary : COLORS.text}
          />
          <Text style={[styles.toolLabel, notesMode && { color: COLORS.primary }]}>
            {notesMode ? t('notesOn') : t('notesOff')}
          </Text>
        </Pressable>
      </View>

      {/* Number Pad: 3x3 Grid in Landscape, 1x9 Row in Portrait */}
      {isLandscape ? (
        <View style={styles.numGrid3x3}>
          {[
            [1, 2, 3],
            [4, 5, 6],
            [7, 8, 9],
          ].map((row, rIdx) => (
            <View key={rIdx} style={styles.numGridRow}>
              {row.map((n) => {
                const left = remainingCounts[n];
                const done = left === 0;
                return (
                  <Pressable
                    key={n}
                    onPress={() => handleNumberPress(n)}
                    style={({ pressed }) => [
                      styles.numBtn,
                      styles.numBtnLandscape,
                      done && styles.numBtnDone,
                      pressed && { transform: [{ scale: 0.94 }] },
                    ]}
                  >
                    <Text
                      style={[
                        styles.numText,
                        { color: sudokuSkin.accent },
                        done && styles.numTextDone,
                      ]}
                    >
                      {n}
                    </Text>
                    <Text style={styles.numCount}>{left}</Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.numPad}>
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => {
            const left = remainingCounts[n];
            const done = left === 0;
            return (
              <Pressable
                key={n}
                onPress={() => handleNumberPress(n)}
                style={({ pressed }) => [
                  styles.numBtn,
                  done && styles.numBtnDone,
                  pressed && { transform: [{ scale: 0.94 }] },
                ]}
              >
                <Text
                  style={[
                    styles.numText,
                    { color: sudokuSkin.accent },
                    done && styles.numTextDone,
                  ]}
                >
                  {n}
                </Text>
                <Text style={styles.numCount}>{left}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: sudokuSkin.screenBg }]}
      edges={['top', 'bottom', 'left', 'right']}
    >
      <GameHeader
        title={t('sudoku')}
        accentColor={sudokuSkin.accent}
        darkText={isDarkSkin}
        showHints={false}
        onNewGame={() => startNew(difficulty)}
      />

      {isLandscape ? (
        <View style={styles.landscapeBody}>
          {gridElement}
          {controlsElement}
        </View>
      ) : (
        <>
          {/* Portrait: Difficulty & Status above Grid, Tools & Numpad below */}
          <View style={styles.diffRow}>
            {DIFFICULTIES.map((d) => (
              <Pressable
                key={d}
                onPress={() => {
                  triggerHaptic('light');
                  startNew(d);
                }}
                style={[
                  styles.diffPill,
                  difficulty === d && { backgroundColor: sudokuSkin.accent },
                ]}
              >
                <Text style={[styles.diffText, difficulty === d && styles.diffTextActive]}>
                  {t(d)}
                </Text>
              </Pressable>
            ))}
          </View>

          <View style={[styles.statusRow, isRTL && styles.rowReverse]}>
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

          {gridElement}

          <View style={styles.toolsRow}>
            <Pressable
              onPress={handleUndo}
              disabled={history.length === 0}
              style={[styles.toolBtn, history.length === 0 && { opacity: 0.4 }]}
            >
              <Ionicons name="arrow-undo" size={20} color={COLORS.text} />
              <Text style={styles.toolLabel}>{t('undo')}</Text>
            </Pressable>

            <Pressable onPress={handleErase} style={styles.toolBtn}>
              <Ionicons name="backspace-outline" size={20} color={COLORS.text} />
              <Text style={styles.toolLabel}>{t('erase')}</Text>
            </Pressable>

            <Pressable
              onPress={() => {
                setNotesMode((m) => !m);
                triggerHaptic('light');
              }}
              style={[styles.toolBtn, notesMode && styles.toolBtnActive]}
            >
              <Ionicons
                name="pencil"
                size={20}
                color={notesMode ? COLORS.primary : COLORS.text}
              />
              <Text style={[styles.toolLabel, notesMode && { color: COLORS.primary }]}>
                {notesMode ? t('notesOn') : t('notesOff')}
              </Text>
            </Pressable>
          </View>

          <View style={styles.numPad}>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => {
              const left = remainingCounts[n];
              const done = left === 0;
              return (
                <Pressable
                  key={n}
                  onPress={() => handleNumberPress(n)}
                  style={({ pressed }) => [
                    styles.numBtn,
                    done && styles.numBtnDone,
                    pressed && { transform: [{ scale: 0.94 }] },
                  ]}
                >
                  <Text
                    style={[
                      styles.numText,
                      { color: sudokuSkin.accent },
                      done && styles.numTextDone,
                    ]}
                  >
                    {n}
                  </Text>
                  <Text style={styles.numCount}>{left}</Text>
                </Pressable>
              );
            })}
          </View>
        </>
      )}

      {/* Out of Lives / Revive Modal */}
      <Modal visible={lost} transparent animationType="fade" statusBarTranslucent>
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
        visible={won}
        title={t('sudokuSolved')}
        coinsEarned={difficulty === 'expert' ? 90 : difficulty === 'hard' ? 70 : 50}
        accentColors={sudokuSkin.gradient}
        stats={[
          { label: t('difficulty'), value: t(difficulty) },
          { label: t('time'), value: formatTime(seconds) },
        ]}
        onPlayAgain={handlePlayAgain}
        onBackToHub={handleBackToHub}
      />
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
  diffPillActive: {
    backgroundColor: COLORS.games.sudoku.primary,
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
  thickRight: { borderRightWidth: 2, borderRightColor: COLORS.text },
  thickBottom: { borderBottomWidth: 2, borderBottomColor: COLORS.text },
  peerCell: { backgroundColor: '#F1F5FF' },
  sameNumCell: { backgroundColor: '#E0E7FF' },
  selectedCell: { backgroundColor: '#6366F1' },
  wrongCell: { backgroundColor: '#FEE2E2' },

  cellText: { fontSize: 20, fontWeight: '800' },
  givenText: { color: COLORS.text },
  userText: { color: COLORS.games.sudoku.primary },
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
  hintTool: { backgroundColor: COLORS.goldLight },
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
