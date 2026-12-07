# Assumptions and open questions

Items marked **open** need Jeff's confirmation.

## Maths and display

1. **Displayed TIVs include synthetic phases.** Step TIVs are taken from the library's PMD
   preparation (undefined phases zeroed, then synthetic phases assigned from the normal form),
   so the drawn points and the PMDs are consistent.
2. **PMD arcs**: radius interpolates linearly by Δm while the angle turns through exactly the
   PMD's Δφ. With period fix off, every arc in the bundled samples lands on the next TIV
   (tested).
3. **Open — period modulus adjustment.** With period fix on, some PMDs do not land on the
   next TIV. Example: C_maj → Eb_dim7, F4: C_maj phase −π/2, Δφ = 0 (period-adjusted),
   but Eb_dim7's F4 phase is 0 with magnitude 1. The viewer draws the PMD as given and links
   its end to the true next TIV with an orange dashed line. How should period-adjusted PMDs
   be *displayed* and *reconstructed* for playback? (Agreed: "we'll see how it works.")
4. **Chord vocabulary**: the library's standard types plus `dim7`, `aug` and `susp` from its
   extended set. Root spellings for display: C Db D Eb E F F# G Ab A Bb B.
5. **Phase orientation**: phase 0 at 3 o'clock looking along the time axis from the start;
   anticlockwise positive.

## Playback (phase 7, to be confirmed when built)

6. Off-lattice reconstructed TIVs snap to the nearest of the 4095 PCPs — "nearest" assumed
   to be Euclidean distance between complex TIVs. **Open.**
7. Voicing: close position above C4 (MIDI 60); optional bass note on the root one octave below
   the chord when the root is known.

## Infrastructure

8. Multi-user is LAN-only in the first version; the server is authoritative for command order.
9. `tiv_pmd` is unpublished, so CI cannot run the library contract tests. **Open:** publish the
   library (even as a public repo) so CI can test the real maths?
