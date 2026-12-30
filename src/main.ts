import './theme.css'
import './style.css'
import { setupSudoku } from './games/sudoku/view'
import { setupPwa } from './pwa'
import { setupRouter } from './router'

setupPwa()
setupRouter(setupSudoku())
