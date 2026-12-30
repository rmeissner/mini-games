import './theme.css'
import './style.css'
import { setupSudoku } from './games/sudoku'
import { setupPwa } from './pwa'
import { setupRouter } from './router'

setupPwa()
setupRouter(setupSudoku())
