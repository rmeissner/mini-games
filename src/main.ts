import './theme.css'
import './style.css'
import { setupBuildInfo } from './build-info'
import { setupEnergyGrid } from './games/energy-grid'
import { setupSudoku } from './games/sudoku'
import { setupPwa } from './pwa'
import { setupRouter } from './router'

setupPwa()
setupBuildInfo()
setupRouter([...setupSudoku(), ...setupEnergyGrid()])
