import { describe, expect, it } from 'vitest';
import { exercise } from '@/test-utils/exercise';
import BlindChessApp from '../blind-chess/BlindChessApp';
import InsightsApp from '../insights/InsightsApp';
import PieceToursApp from '../piece-tours/PieceToursApp';
import RivalriesApp from '../rivalries/RivalriesApp';
import SquareColoursApp from '../square-colours/SquareColoursApp';
import StalkersApp from '../stalkers/StalkersApp';
import VersusMastersApp from '../versus-masters/VersusMastersApp';
import WrappedApp from '../wrapped/WrappedApp';

describe('interactive apps exercise', () => {
  it('exercises BlindChessApp', async () => {
    await exercise(<BlindChessApp />);
    expect(document.body.innerHTML.length).toBeGreaterThan(0);
  });
  it('exercises InsightsApp', async () => {
    await exercise(<InsightsApp />);
    expect(document.body.innerHTML.length).toBeGreaterThan(0);
  });
  it('exercises PieceToursApp', async () => {
    await exercise(<PieceToursApp />);
    expect(document.body.innerHTML.length).toBeGreaterThan(0);
  });
  it('exercises RivalriesApp', async () => {
    await exercise(<RivalriesApp />);
    expect(document.body.innerHTML.length).toBeGreaterThan(0);
  });
  it('exercises SquareColoursApp', async () => {
    await exercise(<SquareColoursApp />);
    expect(document.body.innerHTML.length).toBeGreaterThan(0);
  });
  it('exercises StalkersApp', async () => {
    await exercise(<StalkersApp />);
    expect(document.body.innerHTML.length).toBeGreaterThan(0);
  });
  it('exercises VersusMastersApp', async () => {
    await exercise(<VersusMastersApp />);
    expect(document.body.innerHTML.length).toBeGreaterThan(0);
  });
  it('exercises WrappedApp', async () => {
    await exercise(<WrappedApp />);
    expect(document.body.innerHTML.length).toBeGreaterThan(0);
  });
});
