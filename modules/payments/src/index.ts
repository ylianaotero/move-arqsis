import { buildApp } from './app';

async function main() {
    try {
        const { app, pool, eventBus } = await buildApp();
        const port = process.env.PORT || 3300;
        
        app.listen(port, () => {
            console.log(`Payments service listening on port ${port}`);
        });

        // Graceful shutdown
        process.on('SIGINT', async () => {
            console.log('Shutting down payments service...');
            await pool.end();
            await eventBus.close();
            process.exit(0);
        });
    } catch (error) {
        console.error('Failed to start payments service:', error);
        process.exit(1);
    }
}

main();
