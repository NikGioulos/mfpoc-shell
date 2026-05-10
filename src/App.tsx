import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Header from './components/Header'
import Nav from './components/Nav'
import MfeHost from './components/MfeHost'
import { AppProvider } from './context/AppContext'
import type { MfeManifest } from './mfe.config'

type Props = {
    manifest: MfeManifest
}

export default function App({ manifest }: Props) {
    return (
        <AppProvider>
            <BrowserRouter>
                <Header />
                <Nav mfes={manifest.mfes} />

                <Routes>
                    {manifest.mfes.map(m => (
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
