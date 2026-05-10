import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Header from './components/Header'
import Nav from './components/Nav'
import MfeHost from './components/MfeHost'
import RequirePermission from './components/RequirePermission'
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
                <div style={{ display: 'flex', alignItems: 'stretch', flex: 1 }}>
                    <Nav mfes={manifest.mfes} />
                    <main style={{ flex: 1, padding: 20 }}>
                        <Routes>
                            {manifest.mfes.map(m => (
                                <Route
                                    key={m.key}
                                    path={`${m.path}/*`}
                                    element={
                                        <RequirePermission permission={m.requiredPermission}>
                                            <MfeHost module={m.module} basePath={m.path} />
                                        </RequirePermission>
                                    }
                                />
                            ))}
                        </Routes>
                    </main>
                </div>
            </BrowserRouter>
        </AppProvider>
    )
}
