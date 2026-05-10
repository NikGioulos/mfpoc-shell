import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Header from './components/Header'
import Nav from './components/Nav'
import MfeHost from './components/MfeHost'
import { AppProvider } from './context/AppContext'
import { mfes } from './mfe.config'

export default function App() {
    return (
        <AppProvider>
            <BrowserRouter>
                <Header />
                <Nav />

                <Routes>
                    {mfes.map(m => (
                        <Route
                            key={m.key}
                            path={`${m.path}/*`}
                            element={<MfeHost module={m.module} basePath={m.path} />}
                        />
                    ))}
                </Routes>
            </BrowserRouter>
        </AppProvider>
    )
}
