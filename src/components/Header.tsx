import MandatorPicker from './MandatorPicker'

export default function Header() {
    return (
        <header
            style={{
                padding: 16,
                background: '#222',
                color: 'white',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 16,
            }}
        >
            <h1 style={{ margin: 0, fontSize: 24 }}>My Shell</h1>
            <MandatorPicker />
        </header>
    )
}
