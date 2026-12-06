import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  ScrollView,
  StyleProp,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const ARROW_ACCENT = '#1B5E20';

export interface PortableHorizontalBarProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  /** When true and viewport width >= desktopBreakpoint, wraps pills cleanly into multi-line rows with zero scrolling. */
  wrapOnDesktop?: boolean;
  desktopBreakpoint?: number;
  scrollStep?: number;
  showMobileCue?: boolean;
  accessibilityLabel?: string;
}

export function PortableHorizontalBar({
  children,
  style,
  contentContainerStyle,
  wrapOnDesktop = false,
  desktopBreakpoint = 768,
  scrollStep = 220,
  showMobileCue = true,
  accessibilityLabel,
}: PortableHorizontalBarProps) {
  const { width } = useWindowDimensions();
  const shouldWrap = wrapOnDesktop && width >= desktopBreakpoint;

  const scrollRef = useRef<ScrollView | null>(null);
  const scrollXRef = useRef(0);
  const containerWidthRef = useRef(0);
  const contentWidthRef = useRef(0);

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const recomputeOverflow = useCallback(() => {
    const cw = containerWidthRef.current;
    const sw = contentWidthRef.current;
    const sx = scrollXRef.current;
    if (cw <= 0 || sw <= 0) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    const maxScroll = Math.max(0, sw - cw);
    setCanScrollLeft(sx > 4);
    setCanScrollRight(maxScroll > 6 && sx < maxScroll - 4);
  }, []);

  const handleLayout = useCallback(
    (e: LayoutChangeEvent) => {
      containerWidthRef.current = e.nativeEvent.layout.width;
      recomputeOverflow();
    },
    [recomputeOverflow]
  );

  const handleContentSizeChange = useCallback(
    (w: number) => {
      contentWidthRef.current = w;
      recomputeOverflow();
    },
    [recomputeOverflow]
  );

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollXRef.current = e.nativeEvent.contentOffset.x;
      containerWidthRef.current = e.nativeEvent.layoutMeasurement.width;
      contentWidthRef.current = e.nativeEvent.contentSize.width;
      recomputeOverflow();
    },
    [recomputeOverflow]
  );

  const scrollByDelta = useCallback((delta: number) => {
    const maxScroll = Math.max(0, contentWidthRef.current - containerWidthRef.current);
    const nextX = Math.max(0, Math.min(maxScroll, scrollXRef.current + delta));
    scrollXRef.current = nextX;
    scrollRef.current?.scrollTo({ x: nextX, animated: true });
    recomputeOverflow();
  }, [recomputeOverflow]);

  // On Web, translate vertical mouse-wheel scrolling into smooth horizontal scrolling when bar overflows
  useEffect(() => {
    if (Platform.OS !== 'web' || shouldWrap) return;
    const raw = scrollRef.current as unknown as {
      getScrollableNode?: () => unknown;
    } | null;
    const node = (typeof raw?.getScrollableNode === 'function'
      ? raw.getScrollableNode()
      : raw) as (HTMLElement & {
      addEventListener?: (
        type: string,
        listener: (e: WheelEvent) => void,
        opts?: AddEventListenerOptions
      ) => void;
      removeEventListener?: (type: string, listener: (e: WheelEvent) => void) => void;
    }) | null;

    if (!node || typeof node.addEventListener !== 'function') return;

    const onWheel = (e: WheelEvent) => {
      const overflowX = node.scrollWidth - node.clientWidth;
      if (overflowX <= 4) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        const prev = node.scrollLeft;
        const next = Math.max(0, Math.min(overflowX, prev + e.deltaY));
        if (next !== prev) {
          e.preventDefault();
          node.scrollLeft = next;
          scrollXRef.current = next;
          containerWidthRef.current = node.clientWidth;
          contentWidthRef.current = node.scrollWidth;
          recomputeOverflow();
        }
      }
    };

    node.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      node.removeEventListener?.('wheel', onWheel);
    };
  }, [recomputeOverflow, shouldWrap]);

  if (shouldWrap) {
    return (
      <View
        style={[styles.wrapContainer, style, contentContainerStyle]}
        accessibilityLabel={accessibilityLabel}
      >
        {children}
      </View>
    );
  }

  const isWeb = Platform.OS === 'web';
  const showLeftBtn = isWeb && canScrollLeft;
  const showRightBtn = canScrollRight && (isWeb || showMobileCue);

  return (
    <View style={[styles.outerRow, style]} accessibilityLabel={accessibilityLabel}>
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        onLayout={handleLayout}
        onContentSizeChange={handleContentSizeChange}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        contentContainerStyle={[
          styles.scrollInnerBase,
          contentContainerStyle,
          showLeftBtn && styles.padLeftForArrow,
          showRightBtn && styles.padRightForArrow,
        ]}
      >
        {children}
      </ScrollView>

      {showLeftBtn && (
        <View style={[styles.arrowOverlay, styles.arrowLeftOverlay]} pointerEvents="box-none">
          <TouchableOpacity
            style={styles.arrowBtn}
            onPress={() => scrollByDelta(-scrollStep)}
            accessibilityRole="button"
            accessibilityLabel="Scroll left"
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          >
            <Ionicons name="chevron-back" size={15} color={ARROW_ACCENT} />
          </TouchableOpacity>
        </View>
      )}

      {showRightBtn && (
        <View style={[styles.arrowOverlay, styles.arrowRightOverlay]} pointerEvents="box-none">
          <TouchableOpacity
            style={[styles.arrowBtn, !isWeb && styles.mobileCueBtn]}
            onPress={() => scrollByDelta(scrollStep)}
            accessibilityRole="button"
            accessibilityLabel="Scroll right"
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          >
            <Ionicons name="chevron-forward" size={15} color={ARROW_ACCENT} />
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  outerRow: {
    position: 'relative',
    justifyContent: 'center',
  },
  wrapContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  scrollInnerBase: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  padLeftForArrow: {
    paddingLeft: 32,
  },
  padRightForArrow: {
    paddingRight: 32,
  },
  arrowOverlay: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    justifyContent: 'center',
    zIndex: 4,
  },
  arrowLeftOverlay: {
    left: 2,
  },
  arrowRightOverlay: {
    right: 2,
  },
  arrowBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderWidth: 1,
    borderColor: '#C8DEC9',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
    elevation: 2,
  },
  mobileCueBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(244, 251, 245, 0.94)',
  },
});
