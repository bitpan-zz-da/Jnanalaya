console.log('Server.js is running...');
const express = require('express');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const crypto = require('crypto');

const app = express();
const port = 1234;

const booksDirectory = path.join(__dirname, '..');
const bookExtensions = ['.pdf', '.epub', '.djvu'];
const thumbnailDir = path.join(__dirname, 'public', 'thumbnails');
const pdftoppmPath = '/opt/homebrew/bin/pdftoppm';
const favoritesPath = path.join(__dirname, 'public', 'favorites.json');
const metadataPath = path.join(__dirname, 'metadata.json');

let favorites = new Set();
let allBooks = []; // This will now be loaded from metadata.json

// Load favorites on startup
if (fs.existsSync(favoritesPath)) {
    const favsData = fs.readFileSync(favoritesPath);
    favorites = new Set(JSON.parse(favsData));
    console.log(`Loaded ${favorites.size} favorites from ${favoritesPath}`);
} else {
    fs.writeFileSync(favoritesPath, JSON.stringify([]));
    console.log(`Created empty favorites.json at ${favoritesPath}`);
}

// Load metadata on startup
if (fs.existsSync(metadataPath)) {
    const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
    allBooks = metadata.map(book => ({
        ...book,
        isFavorite: favorites.has(book.path),
        thumbnail: book.thumbnail && fs.existsSync(path.join(__dirname, 'public', book.thumbnail)) ? book.thumbnail : null
    }));
    console.log(`Loaded ${allBooks.length} books from metadata.json`);
} else {
    console.error('metadata.json not found. Please run generate_metadata.js first.');
}

app.use(express.json());
app.use(express.static('public'));

// This function is now only used for thumbnail generation, not for finding books for the API
function findBooksForThumbnails() {
    const booksToProcess = [];
    const files = fs.readdirSync(booksDirectory);
    // Simplified scan for thumbnail generation, assuming metadata.json has full list
    allBooks.forEach(book => {
        if (book.extension === '.pdf' && !fs.existsSync(path.join(__dirname, 'public', book.thumbnail))) {
            booksToProcess.push(book);
        }
    });
    return booksToProcess;
}

function generateThumbnails() {
    console.log('Starting thumbnail generation for missing thumbnails...');
    const booksToGenerate = allBooks.filter(book => book.extension === '.pdf' && !fs.existsSync(path.join(__dirname, 'public', book.thumbnail)));

    booksToGenerate.forEach(book => {
        const thumbnailFullPath = path.join(__dirname, 'public', book.thumbnail);
        const command = `${pdftoppmPath} -f 1 -l 1 -png -singlefile "${book.path}" "${thumbnailFullPath.replace('.png', '')}"`;
        exec(command, (error) => {
            if (error) {
                console.error(`Error generating thumbnail for ${book.path}: ${error}`);
            } else {
                console.log(`Generated thumbnail for ${book.title}`);
                // Update the book object in allBooks to reflect the new thumbnail
                const index = allBooks.findIndex(b => b.path === book.path);
                if (index !== -1) {
                    allBooks[index].thumbnail = book.thumbnail; // Update the thumbnail URL
                }
            }
        });
    });
}

app.get('/api/books', async (req, res) => {
    // Re-check favorites and thumbnail existence before sending
    const booksWithCurrentStatus = allBooks.map(book => ({
        ...book,
        isFavorite: favorites.has(book.path),
        thumbnail: book.thumbnail && fs.existsSync(path.join(__dirname, 'public', book.thumbnail)) ? book.thumbnail : null
    }));
    res.json(booksWithCurrentStatus);
    // generateThumbnails(); // Temporarily commented out to debug 500 error
});

app.post('/api/toggle-favorite', (req, res) => {
    try {
        const { path } = req.body;
        console.log('Toggling favorite for:', path);
        if (favorites.has(path)) {
            favorites.delete(path);
        } else {
            favorites.add(path);
        }
        fs.writeFileSync(favoritesPath, JSON.stringify([...favorites]));
        console.log('Favorites updated:', [...favorites]);
        res.json({ success: true, isFavorite: favorites.has(path) });
    } catch (error) {
        console.error('Error in /api/toggle-favorite:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/open-book', (req, res) => {
    const bookPath = req.query.path;
    if (bookPath && allBooks.some(book => book.path === bookPath)) {
        exec(`open "${bookPath}"`, (error) => { if (error) res.status(500).send('Error'); else res.send('Opened'); });
    } else {
        res.status(400).send('Invalid path');
    }
});

app.listen(port, '0.0.0.0', () => console.log(`Server is running on http://0.0.0.0:${port}`));