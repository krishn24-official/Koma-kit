import { describe, expect, it } from 'vitest';
import { FADE_SECONDS, secondsEach, slideAt, statusLength } from '@/utils/statusVideo';
import { isUpiId, qrMatrix, upiAmount, upiLink } from '@/utils/upiQr';

describe('UPI QR', () => {
  it('accepts real-looking UPI IDs and rejects others', () => {
    for (const id of ['9876543210@ybl', 'shop.name@okaxis', 'a_b-c@paytm', ' ravi@upi ']) {
      expect(isUpiId(id), id).toBe(true);
    }
    for (const id of ['', 'ravi', '@ybl', 'ravi@', 'ra vi@ybl', 'ravi@@ybl', 'ravi@1bank']) {
      expect(isUpiId(id), id).toBe(false);
    }
  });

  it('reads amounts as rupees with two decimals', () => {
    expect(upiAmount('250')).toBe('250.00');
    expect(upiAmount('₹ 1,250.5')).toBe('1250.50');
    expect(upiAmount('0')).toBe('');
    expect(upiAmount('12.345')).toBe('');
    expect(upiAmount('abc')).toBe('');
    expect(upiAmount('200000')).toBe('');
  });

  it('builds a upi://pay link with the parts encoded', () => {
    expect(upiLink({ id: 'ravi@ybl', name: 'Sharma & Sons', amount: '99.5', note: 'Tea' })).toBe(
      'upi://pay?pa=ravi%40ybl&pn=Sharma%20%26%20Sons&am=99.50&cu=INR&tn=Tea',
    );
    expect(upiLink({ id: 'ravi@ybl', name: '' })).toBe('upi://pay?pa=ravi%40ybl&cu=INR');
    expect(upiLink({ id: 'r@ybl', name: 'शर्मा' })).toContain(`pn=${encodeURIComponent('शर्मा')}`);
  });

  it('makes a QR code with its three finder squares', () => {
    const m = qrMatrix(upiLink({ id: 'ravi@ybl', name: 'Ravi' }));
    expect(m.size).toBeGreaterThanOrEqual(21);
    expect((m.size - 17) % 4).toBe(0);
    for (const [r, c] of [
      [0, 0],
      [0, m.size - 7],
      [m.size - 7, 0],
    ]) {
      expect(m.dark(r!, c!)).toBe(true);
      expect(m.dark(r! + 1, c! + 1)).toBe(false);
      expect(m.dark(r! + 3, c! + 3)).toBe(true);
    }
  });
});

describe('Status timeline', () => {
  it('keeps every Status within 30 seconds', () => {
    expect(secondsEach(3, 4)).toBe(4);
    expect(secondsEach(10, 6)).toBe(3);
    expect(statusLength(10, 6)).toBe(30);
    expect(statusLength(8, 5)).toBe(30);
    expect(statusLength(2, 2.5)).toBe(5);
  });

  it('shows each photo in turn and fades into the next', () => {
    expect(slideAt(0, 3, 3)).toEqual({ index: 0, progress: 0, next: null, mix: 0 });
    expect(slideAt(1.5, 3, 3)).toMatchObject({ index: 0, next: null });
    const fading = slideAt(3 - FADE_SECONDS / 2, 3, 3);
    expect(fading.index).toBe(0);
    expect(fading.next).toBe(1);
    expect(fading.mix).toBeCloseTo(0.5, 5);
    expect(slideAt(3.1, 3, 3).index).toBe(1);
    // The last photo doesn't fade into anything, even at the very end.
    expect(slideAt(8.9, 3, 3)).toMatchObject({ index: 2, next: null });
    expect(slideAt(12, 3, 3)).toMatchObject({ index: 2, progress: 1 });
  });
});
