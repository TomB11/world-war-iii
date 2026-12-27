/** assets/capitals/*.jpg are named after each faction's capital art, not always the faction id itself (arabia-league's is just "arabia"). */
export const CAPITAL_IMAGE_IDS: Readonly<Record<string, string>> = {
  'arabia-league': 'arabia',
};

/** How long the headquarters card stays open by itself at the start of a human's turn. */
export const TURN_START_CARD_MS = 4500;
