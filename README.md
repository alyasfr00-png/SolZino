# Solzino

Run it:

    npm install
    npm run house-key      # once: creates the server wallet and saves it in .env.local
    npm run dev            # then open http://localhost:3000

Put these in .env.local (see .env.example):

    NEXT_PUBLIC_PRIVY_APP_ID=...
    NEXT_PUBLIC_SOLANA_NETWORK=devnet

Never share or commit .env.local (it holds the house wallet key).
