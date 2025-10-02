
const App = () => {
    const [books, setBooks] = React.useState([]);
    const [searchTerm, setSearchTerm] = React.useState('');
    const [selectedCategory, setSelectedCategory] = React.useState('All');
    const [isLoading, setIsLoading] = React.useState(true);
    const [showScroll, setShowScroll] = React.useState(false);
    const [theme, setTheme] = React.useState(() => localStorage.getItem('theme') || 'light');
    const [selectedBook, setSelectedBook] = React.useState(null);
    const [sortOrder, setSortOrder] = React.useState('title-asc'); // New state for sorting

    const warmColors = ['#d9a3ad', '#d9c29a', '#d5d5b3', '#b39976', '#d9b99d', '#ccc376', '#c4c4d5', '#d0bd98'];
    const getColorForBook = (title) => {
        let hash = 0;
        for (let i = 0; i < title.length; i++) hash = title.charCodeAt(i) + ((hash << 5) - hash);
        return warmColors[Math.abs(hash % warmColors.length)];
    };

    const shuffleArray = (array) => {
        let currentIndex = array.length, randomIndex;
        while (currentIndex != 0) {
            randomIndex = Math.floor(Math.random() * currentIndex);
            currentIndex--;
            [array[currentIndex], array[randomIndex]] = [array[randomIndex], array[currentIndex]];
        }
        return array;
    };

    React.useEffect(() => {
        document.body.className = theme;
        localStorage.setItem('theme', theme);
    }, [theme]);

    const [visibleBooks, setVisibleBooks] = React.useState([]);
    const timersRef = React.useRef([]); // Use an array to store all timer IDs
    const [initialLoadComplete, setInitialLoadComplete] = React.useState(false);

    React.useEffect(() => {
        if (searchTerm) {
            setInitialLoadComplete(false);
        }
    }, [searchTerm]);

    React.useEffect(() => {
        console.log('visibleBooks updated:', visibleBooks);
    }, [visibleBooks]);

    React.useEffect(() => {
        Promise.all([
            fetch('/api/books').then(res => res.json()),
            fetch('/favorites.json').then(res => res.json())
        ]).then(([booksData, favoritesData]) => {
            const favoritesSet = new Set(favoritesData);
            const updatedBooks = booksData.map(book => ({
                ...book,
                isFavorite: favoritesSet.has(book.path),
            }));
            setBooks(updatedBooks);
            setIsLoading(false); // Data is fetched, hide initial loader
        });

        return () => {
            timersRef.current.forEach(timer => clearTimeout(timer));
        };
    }, []); // Runs only once on mount

    // Manage rendering based on filteredAndSortedBooks (staggered on initial load, instant otherwise)
    React.useEffect(() => {
        console.log('filteredAndSortedBooks updated:', filteredAndSortedBooks);
        setVisibleBooks([]); // Clear visible books whenever filtered/sorted list changes
        let animationFrameId;

        if (!isLoading && filteredAndSortedBooks.length > 0) {
            if (initialLoadComplete) {
                // If initial load is complete, render instantly
                setVisibleBooks(filteredAndSortedBooks);
            } else {
                // Only initiate staggered display if initial load is not complete and data is available
                console.log('Initiating staggered display.');
                console.time('StaggeredLoad');
                let currentBookIndex = 0;
                const totalDuration = 1500; // Target duration in milliseconds
                let startTime = null;

                const animate = (timestamp) => {
                    if (!startTime) startTime = timestamp;
                    const progress = timestamp - startTime;
                    const booksToShow = Math.floor((progress / totalDuration) * filteredAndSortedBooks.length);

                    if (currentBookIndex < booksToShow) {
                        setVisibleBooks(filteredAndSortedBooks.slice(0, booksToShow));
                        currentBookIndex = booksToShow;
                    }

                    if (progress < totalDuration) {
                        animationFrameId = requestAnimationFrame(animate);
                    } else {
                        setVisibleBooks(filteredAndSortedBooks); // Ensure all books are visible at the end
                        setInitialLoadComplete(true); // Set to true after initial staggered render
                        console.log('Initial staggered render complete.');
                        console.timeEnd('StaggeredLoad');
                    }
                };

                animationFrameId = requestAnimationFrame(animate);
            }
        } else if (filteredAndSortedBooks.length === 0) {
            setVisibleBooks([]); // Clear visible books if no books to display
        }

        return () => {
            if (animationFrameId) {
                cancelAnimationFrame(animationFrameId);
            }
        };
    }, [filteredAndSortedBooks, isLoading, selectedCategory, initialLoadComplete]);

    const checkScrollTop = () => {
        if (!showScroll && window.pageYOffset > 400) setShowScroll(true);
        else if (showScroll && window.pageYOffset <= 400) setShowScroll(false);
    };
    const scrollTop = () => window.scrollTo({top: 0, behavior: 'smooth'});
    window.addEventListener('scroll', checkScrollTop);

    const handleOpenBook = (bookPath) => fetch(`/api/open-book?path=${encodeURIComponent(bookPath)}`);

    const toggleFavorite = (bookPath) => {
        setBooks(prevBooks => {
            const newBooks = prevBooks.map(b => {
                if (b.path === bookPath) {
                    return { ...b, isFavorite: !b.isFavorite };
                }
                return b;
            });
            return newBooks;
        });
        fetch('/api/toggle-favorite', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path: bookPath }),
        });
    };

    const allCategories = ['All', 'Favorites', ...new Set(books.map(book => book.category).filter(cat => cat !== 'Favorites'))];

    const getSortedBooks = React.useMemo(() => {
        console.log('Sorting books by:', sortOrder);
        let sortableBooks = [...books];
        if (sortOrder === 'title-asc') {
            return sortableBooks.sort((a, b) => a.title.localeCompare(b.title));
        } else if (sortOrder === 'title-desc') {
            return sortableBooks.sort((a, b) => b.title.localeCompare(a.title));
        } else if (sortOrder === 'author-asc') {
            return sortableBooks.sort((a, b) => a.author.localeCompare(b.author));
        } else if (sortOrder === 'author-desc') {
            return sortableBooks.sort((a, b) => b.author.localeCompare(a.author));
        }
        return sortableBooks; // Default to original order if no sort
    }, [books, sortOrder]);

    const filteredAndSortedBooks = React.useMemo(() => {
        const booksToFilter = getSortedBooks;
        const filtered = booksToFilter.filter(book => {
            const categoryMatch = selectedCategory === 'All' || 
                                  (selectedCategory === 'Favorites' ? book.isFavorite : book.category === selectedCategory);
            const searchMatch = book.title.toLowerCase().includes(searchTerm.toLowerCase()) || 
                                book.author.toLowerCase().includes(searchTerm.toLowerCase());
            return categoryMatch && searchMatch;
        });
        return filtered;
    }, [getSortedBooks, selectedCategory, searchTerm]);

    const toggleTheme = () => setTheme(theme === 'light' ? 'dark' : 'light');

    return (
        <div className="container-fluid">
            {showScroll && <div className="scrollTop" onClick={scrollTop}>&#8679;</div>}
            <header className="my-4 library-header">
                <div className="header-content">
                    <h1 className="text-center library-title">Jnanalaya - Pustakadhama</h1>
                    <div className="search-and-sort-controls">
                        <div className="search-bar-container">
                            <input type="text" className="form-control" placeholder="Search by title or author..." onChange={(e) => { setSearchTerm(e.target.value); }} />
                        </div>
                        <select className="form-control sort-dropdown" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)}>
                            <option value="" disabled>Sort by</option>
                            <option value="title-asc">Title (A-Z)</option>
                            <option value="title-desc">Title (Z-A)</option>
                            <option value="author-asc">Author (A-Z)</option>
                            <option value="author-desc">Author (Z-A)</option>
                        </select>
                    </div>
                </div>
                <div className="header-controls">
                    <div className="theme-switcher-container">
                        <label className="theme-switcher"><input type="checkbox" checked={theme === 'dark'} onChange={toggleTheme} /><span className="slider"></span></label>
                    </div>
                </div>
            </header>

            <nav className="categories-nav">
                <ul className="nav nav-pills justify-content-center">
                    {allCategories.map(category => (
                        <li className="nav-item" key={category}>
                            <a className={`nav-link ${selectedCategory === category ? 'active' : ''} ${category === 'Favorites' ? 'favorites-link' : ''}`} href="#" 
                                onClick={() => { setSelectedCategory(category); }} 
                                onMouseEnter={(e) => e.target.style.color = getColorForBook(category)}
                                onMouseLeave={(e) => e.target.style.color = ''}
                            >{category}</a>
                        </li>
                    ))}
                </ul>
            </nav>

            <main className="mt-4">
                {isLoading ? <div className="loader"></div> : (
                    <div key={`${selectedCategory}-${searchTerm}-${filteredAndSortedBooks.length}`} className={`book-grid-container ${selectedCategory === 'Favorites' ? 'favorites-section' : ''}`}>
                        {visibleBooks.map(book => {
                            return (
                                <div key={book.path} className="book-grid-item" onClick={() => setSelectedBook(book)}>
                                    <div className={`book-cover ${book.thumbnail ? 'has-thumbnail' : ''}`} style={{ backgroundColor: getColorForBook(book.title) }}>
                                        <div className={`favorite-star ${book.isFavorite ? 'favorited' : ''}`} onClick={() => toggleFavorite(book.path)}>&#9733;</div>
                                        {book.thumbnail ? <img src={book.thumbnail} alt={book.title} className="book-cover-thumbnail" /> : (
                                            <React.Fragment>
                                                <div className="book-cover-title">{book.title}</div>
                                                <div className="book-cover-author">{book.author}</div>
                                            </React.Fragment>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </main>

            {selectedBook && (
                <div className="modal-overlay" onClick={() => setSelectedBook(null)}>
                    <div className="modal-content" onClick={e => e.stopPropagation()}>
                        <button className="modal-close" onClick={() => setSelectedBook(null)}>&times;</button>
                        <div className="modal-body">
                            <div className="modal-cover-container">
                                {selectedBook.thumbnail ? <img src={selectedBook.thumbnail} alt={selectedBook.title} className="modal-cover-image" /> : 
                                    <div className="modal-generated-cover" style={{ backgroundColor: getColorForBook(selectedBook.title) }}>
                                        <h3>{selectedBook.title}</h3><p>{selectedBook.author}</p>
                                    </div>
                                }
                            </div>
                            <div className="modal-details">
                                <h2>{selectedBook.title}</h2>
                                <p><strong>Author:</strong> {selectedBook.author}</p>
                                <p><strong>Category:</strong> {selectedBook.category}</p>
                                <button className="btn-open-book" onClick={() => handleOpenBook(selectedBook.path)}>Open Book</button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

ReactDOM.render(<App />, document.getElementById('root'));
