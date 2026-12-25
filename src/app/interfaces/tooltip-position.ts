/** Where a viewport-positioned tooltip is drawn, in px. */
export interface TooltipPosition {
  readonly left: number;
  readonly top: number;
  /** Horizontal position of the arrow inside the tooltip, so it still points at the target when the tooltip is pushed sideways. */
  readonly arrowLeft: number;
  /** True when there was no room above the target. */
  readonly below: boolean;
}
