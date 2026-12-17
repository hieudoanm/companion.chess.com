import type { FC } from 'react';
import BlindChessApp from '@/components/apps/blind-chess/BlindChessApp';
import PieceToursApp from '@/components/apps/piece-tours/PieceToursApp';
import SquareColoursApp from '@/components/apps/square-colours/SquareColoursApp';

export interface App {
  slug: string;
  title: string;
  description: string;
  tags: string[];
  Component: FC;
}

export const APPS: App[] = [
  {
    slug: 'blind-chess',
    title: 'Blind Chess',
    description:
      'Practice blindfold chess in the browser — play both sides from memory with SAN or UCI moves, hide the board entirely, and export the PGN. Runs fully client-side on chess.js.',
    tags: ['chess', 'practice', 'blindfold'],
    Component: BlindChessApp,
  },
  {
    slug: 'square-colours',
    title: 'Square colours',
    description:
      'Train board vision — name a square, then call its colour from memory. Streaks and accuracy tracked as you go.',
    tags: ['chess', 'practice', 'fundamentals'],
    Component: SquareColoursApp,
  },
  {
    slug: 'piece-tours',
    title: 'Piece tours',
    description:
      'Map a route for a piece between two squares — bishops, knights, rooks and queens, validated move by move. Includes a solver for when you get stuck.',
    tags: ['chess', 'practice', 'fundamentals'],
    Component: PieceToursApp,
  },
];

export const getApp = (slug: string): App | undefined =>
  APPS.find((app) => app.slug === slug);
