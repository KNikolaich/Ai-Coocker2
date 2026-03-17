import React, { useState, useEffect } from 'react';
import { auth, db, signIn, logOut } from './firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, onSnapshot, setDoc, collection, query, orderBy, getDocFromServer } from 'firebase/firestore';
import { Camera, Upload, MessageSquare, Heart, Settings, LogIn, LogOut, ChefHat, Sparkles, Trash2, Plus, Volume2, Mic, MicOff } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { analyzeImages, generateRecipes, chatWithChef, speakText, Recipe } from './services/gemini';
import ReactMarkdown from 'react-markdown';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [theme, setTheme] = useState('light');
  const [activeTab, setActiveTab] = useState<'upload' | 'chat' | 'recipes' | 'favorites' | 'settings'>('upload');
  const [ingredients, setIngredients] = useState<string[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [favorites, setFavorites] = useState<Recipe[]>([]);
  const [preferences, setPreferences] = useState({
    diet: 'none',
    allergies: [] as string[],
    customPreferences: ''
  });
  const [chatMessages, setChatMessages] = useState<{ role: 'user' | 'chef'; text: string }[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);

  useEffect(() => {
    // Test Firestore connection
    const testConnection = async () => {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (error) {
        if (error instanceof Error && error.message.includes('the client is offline')) {
          console.error("Please check your Firebase configuration.");
        }
      }
    };
    testConnection();

    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (u) {
        // Load user preferences
        onSnapshot(doc(db, 'users', u.uid), (doc) => {
          if (doc.exists()) {
            setPreferences(doc.data() as any);
          }
        });
        // Load favorites
        const q = query(collection(db, 'users', u.uid, 'favorites'), orderBy('savedAt', 'desc'));
        onSnapshot(q, (snapshot) => {
          setFavorites(snapshot.docs.map(d => d.data() as Recipe));
        });
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    setIsLoading(true);
    const base64Images: string[] = [];
    for (let i = 0; i < files.length; i++) {
      const reader = new FileReader();
      const promise = new Promise<string>((resolve) => {
        reader.onload = (e) => resolve(e.target?.result as string);
      });
      reader.readAsDataURL(files[i]);
      base64Images.push(await promise);
    }

    try {
      const found = await analyzeImages(base64Images);
      setIngredients(prev => Array.from(new Set([...prev, ...found])));
      setActiveTab('upload');
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGenerateRecipes = async () => {
    if (ingredients.length === 0) return;
    setIsLoading(true);
    try {
      const result = await generateRecipes(ingredients, preferences);
      setRecipes(result);
      setActiveTab('recipes');
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendMessage = async (text: string) => {
    if (!text.trim()) return;
    const newMessages = [...chatMessages, { role: 'user' as const, text }];
    setChatMessages(newMessages);
    setIsLoading(true);
    try {
      const response = await chatWithChef(text, ingredients.join(', '));
      setChatMessages([...newMessages, { role: 'chef' as const, text: response }]);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const toggleFavorite = async (recipe: Recipe) => {
    if (!user) {
      signIn();
      return;
    }
    const isFav = favorites.some(f => f.id === recipe.id);
    const favRef = doc(db, 'users', user.uid, 'favorites', recipe.id);
    if (isFav) {
      // Logic for deleting would go here, but for simplicity we just add/update
      // In a real app, you'd use deleteDoc
    } else {
      await setDoc(favRef, { ...recipe, uid: user.uid, savedAt: new Date().toISOString() });
    }
  };

  const handleSpeak = async (text: string) => {
    const base64 = await speakText(text);
    if (base64) {
      const audio = new Audio(`data:audio/mp3;base64,${base64}`);
      audio.play();
    }
  };

  return (
    <div className="min-h-screen flex flex-col font-sans">
      {/* Header */}
      <header className="sticky top-0 z-50 card border-b px-4 py-3 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 bg-emerald-500 rounded-xl flex items-center justify-center text-white shadow-lg">
            <ChefHat size={24} />
          </div>
          <h1 className="text-xl font-bold tracking-tight">AI-Кулинар</h1>
        </div>
        <div className="flex items-center gap-3">
          {user ? (
            <button onClick={logOut} className="p-2 rounded-full hover:bg-black/5 transition-colors">
              <LogOut size={20} />
            </button>
          ) : (
            <button onClick={signIn} className="flex items-center gap-2 px-4 py-2 bg-emerald-500 text-white rounded-full font-medium hover:bg-emerald-600 transition-colors shadow-md">
              <LogIn size={18} />
              <span>Войти</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto pb-24">
        <AnimatePresence mode="wait">
          {activeTab === 'upload' && (
            <motion.div
              key="upload"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="p-4 max-w-2xl mx-auto space-y-6"
            >
              <div className="text-center space-y-2">
                <h2 className="text-3xl font-bold">Что в холодильнике?</h2>
                <p className="opacity-70">Сфотографируйте продукты или загрузите фото чека</p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <label className="flex flex-col items-center justify-center aspect-square card rounded-3xl border-2 border-dashed border-emerald-500/30 hover:border-emerald-500 cursor-pointer transition-all group">
                  <Camera size={48} className="text-emerald-500 group-hover:scale-110 transition-transform" />
                  <span className="mt-2 font-medium">Камера</span>
                  <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handleImageUpload} />
                </label>
                <label className="flex flex-col items-center justify-center aspect-square card rounded-3xl border-2 border-dashed border-emerald-500/30 hover:border-emerald-500 cursor-pointer transition-all group">
                  <Upload size={48} className="text-emerald-500 group-hover:scale-110 transition-transform" />
                  <span className="mt-2 font-medium">Галерея</span>
                  <input type="file" accept="image/*" multiple className="hidden" onChange={handleImageUpload} />
                </label>
              </div>

              {ingredients.length > 0 && (
                <div className="card rounded-3xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold flex items-center gap-2">
                      <Sparkles size={20} className="text-emerald-500" />
                      Найденные продукты
                    </h3>
                    <button onClick={() => setIngredients([])} className="text-red-500 hover:bg-red-50 p-2 rounded-full transition-colors">
                      <Trash2 size={18} />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {ingredients.map((ing, i) => (
                      <span key={i} className="px-3 py-1 bg-emerald-500/10 text-emerald-600 rounded-full text-sm font-medium border border-emerald-500/20">
                        {ing}
                      </span>
                    ))}
                    <button className="px-3 py-1 border border-dashed border-emerald-500/50 text-emerald-500 rounded-full text-sm font-medium flex items-center gap-1">
                      <Plus size={14} /> Добавить
                    </button>
                  </div>
                  <button
                    onClick={handleGenerateRecipes}
                    disabled={isLoading}
                    className="w-full py-4 bg-emerald-500 text-white rounded-2xl font-bold text-lg shadow-lg hover:bg-emerald-600 disabled:opacity-50 transition-all"
                  >
                    {isLoading ? 'Анализирую...' : 'Подобрать рецепты'}
                  </button>
                </div>
              )}
            </motion.div>
          )}

          {activeTab === 'recipes' && (
            <motion.div
              key="recipes"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="p-4 max-w-2xl mx-auto space-y-6"
            >
              <h2 className="text-2xl font-bold">Рекомендованные рецепты</h2>
              {recipes.length === 0 && !isLoading && (
                <div className="text-center py-12 opacity-50">
                  <ChefHat size={64} className="mx-auto mb-4" />
                  <p>Загрузите продукты, чтобы увидеть рецепты</p>
                </div>
              )}
              <div className="space-y-4">
                {recipes.map((recipe) => (
                  <div key={recipe.id} className="card rounded-3xl overflow-hidden shadow-sm hover:shadow-md transition-shadow">
                    <div className="p-6 space-y-4">
                      <div className="flex justify-between items-start">
                        <h3 className="text-xl font-bold">{recipe.title}</h3>
                        <button onClick={() => toggleFavorite(recipe)} className={cn("p-2 rounded-full transition-colors", favorites.some(f => f.id === recipe.id) ? "text-red-500 bg-red-50" : "hover:bg-black/5")}>
                          <Heart size={20} fill={favorites.some(f => f.id === recipe.id) ? "currentColor" : "none"} />
                        </button>
                      </div>
                      <div className="flex gap-4 text-sm opacity-70">
                        <span className="flex items-center gap-1">⏱ {recipe.time}</span>
                        <span className="flex items-center gap-1">📊 {recipe.difficulty}</span>
                      </div>
                      <div className="space-y-2">
                        <p className="font-bold text-sm uppercase tracking-wider opacity-50">Ингредиенты</p>
                        <ul className="list-disc list-inside text-sm space-y-1">
                          {recipe.ingredients.map((ing, i) => <li key={i}>{ing}</li>)}
                        </ul>
                      </div>
                      <div className="space-y-2">
                        <p className="font-bold text-sm uppercase tracking-wider opacity-50">Инструкция</p>
                        <div className="text-sm prose prose-sm max-w-none">
                          <ReactMarkdown>{recipe.instructions}</ReactMarkdown>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {activeTab === 'chat' && (
            <motion.div
              key="chat"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col h-[calc(100vh-160px)] p-4 max-w-2xl mx-auto"
            >
              <div className="flex-1 overflow-y-auto space-y-4 mb-4 pr-2">
                {chatMessages.length === 0 && (
                  <div className="text-center py-12 opacity-50">
                    <MessageSquare size={48} className="mx-auto mb-2" />
                    <p>Спросите шеф-повара о чем угодно!</p>
                  </div>
                )}
                {chatMessages.map((msg, i) => (
                  <div key={i} className={cn("flex", msg.role === 'user' ? "justify-end" : "justify-start")}>
                    <div className={cn("max-w-[80%] p-4 rounded-2xl shadow-sm", msg.role === 'user' ? "bg-emerald-500 text-white" : "card")}>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-bold uppercase opacity-50">{msg.role === 'user' ? 'Вы' : 'Шеф'}</span>
                        {msg.role === 'chef' && (
                          <button onClick={() => handleSpeak(msg.text)} className="p-1 hover:bg-black/5 rounded">
                            <Volume2 size={14} />
                          </button>
                        )}
                      </div>
                      <div className="prose prose-sm prose-invert">
                        <ReactMarkdown>{msg.text}</ReactMarkdown>
                      </div>
                    </div>
                  </div>
                ))}
                {isLoading && (
                  <div className="flex justify-start">
                    <div className="card p-4 rounded-2xl animate-pulse">Думаю...</div>
                  </div>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Задайте вопрос..."
                  className="flex-1 card px-4 py-3 rounded-2xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      handleSendMessage(e.currentTarget.value);
                      e.currentTarget.value = '';
                    }
                  }}
                />
                <button className="p-3 bg-emerald-500 text-white rounded-2xl shadow-md hover:bg-emerald-600 transition-colors">
                  <Mic size={24} />
                </button>
              </div>
            </motion.div>
          )}

          {activeTab === 'favorites' && (
            <motion.div
              key="favorites"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="p-4 max-w-2xl mx-auto space-y-6"
            >
              <h2 className="text-2xl font-bold">Избранные рецепты</h2>
              {!user && (
                <div className="text-center py-12 card rounded-3xl p-8">
                  <p className="mb-4 opacity-70">Войдите, чтобы сохранять любимые рецепты</p>
                  <button onClick={signIn} className="px-6 py-3 bg-emerald-500 text-white rounded-full font-bold shadow-lg">Войти через Google</button>
                </div>
              )}
              {user && favorites.length === 0 && (
                <div className="text-center py-12 opacity-50">
                  <Heart size={64} className="mx-auto mb-4" />
                  <p>У вас пока нет избранных рецептов</p>
                </div>
              )}
              <div className="space-y-4">
                {favorites.map((recipe) => (
                  <div key={recipe.id} className="card rounded-3xl p-6 space-y-4">
                    <div className="flex justify-between items-start">
                      <h3 className="text-xl font-bold">{recipe.title}</h3>
                      <button onClick={() => toggleFavorite(recipe)} className="text-red-500 p-2 rounded-full bg-red-50">
                        <Heart size={20} fill="currentColor" />
                      </button>
                    </div>
                    <p className="text-sm opacity-70">{recipe.time} • {recipe.difficulty}</p>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {activeTab === 'settings' && (
            <motion.div
              key="settings"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="p-4 max-w-2xl mx-auto space-y-8"
            >
              <section className="space-y-4">
                <h2 className="text-2xl font-bold flex items-center gap-2">
                  <Settings size={24} /> Настройки
                </h2>
                <div className="card rounded-3xl p-6 space-y-6">
                  <div className="space-y-3">
                    <label className="text-sm font-bold uppercase opacity-50">Тема оформления</label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {['light', 'dark', 'warm', 'cold', 'vanilla', 'chocolate', 'desert'].map((t) => (
                        <button
                          key={t}
                          onClick={() => setTheme(t)}
                          className={cn(
                            "px-3 py-2 rounded-xl text-sm font-medium capitalize border transition-all",
                            theme === t ? "bg-emerald-500 text-white border-emerald-500 shadow-md" : "hover:bg-black/5 border-transparent"
                          )}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-3">
                    <label className="text-sm font-bold uppercase opacity-50">Диета</label>
                    <select
                      value={preferences.diet}
                      onChange={(e) => {
                        const newPrefs = { ...preferences, diet: e.target.value };
                        setPreferences(newPrefs);
                        if (user) setDoc(doc(db, 'users', user.uid), newPrefs);
                      }}
                      className="w-full card px-4 py-3 rounded-xl focus:outline-none"
                    >
                      <option value="none">Нет ограничений</option>
                      <option value="vegan">Веган</option>
                      <option value="vegetarian">Вегетарианец</option>
                      <option value="gluten-free">Без глютена</option>
                    </select>
                  </div>

                  <div className="space-y-3">
                    <label className="text-sm font-bold uppercase opacity-50">Аллергии</label>
                    <div className="flex flex-wrap gap-2">
                      {['Лактоза', 'Орехи', 'Яйца', 'Морепродукты'].map((a) => (
                        <button
                          key={a}
                          onClick={() => {
                            const newAllergies = preferences.allergies.includes(a)
                              ? preferences.allergies.filter(x => x !== a)
                              : [...preferences.allergies, a];
                            const newPrefs = { ...preferences, allergies: newAllergies };
                            setPreferences(newPrefs);
                            if (user) setDoc(doc(db, 'users', user.uid), newPrefs);
                          }}
                          className={cn(
                            "px-4 py-2 rounded-full text-sm font-medium border transition-all",
                            preferences.allergies.includes(a) ? "bg-red-500 text-white border-red-500" : "hover:bg-black/5 border-transparent"
                          )}
                        >
                          {a}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </section>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Navigation Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-50 card border-t px-2 py-3 flex items-center justify-around shadow-[0_-4px_12px_rgba(0,0,0,0.05)]">
        <button onClick={() => setActiveTab('upload')} className={cn("flex flex-col items-center gap-1 p-2 rounded-2xl transition-all", activeTab === 'upload' ? "text-emerald-500 scale-110" : "opacity-50")}>
          <Camera size={24} />
          <span className="text-[10px] font-bold uppercase">Фото</span>
        </button>
        <button onClick={() => setActiveTab('recipes')} className={cn("flex flex-col items-center gap-1 p-2 rounded-2xl transition-all", activeTab === 'recipes' ? "text-emerald-500 scale-110" : "opacity-50")}>
          <ChefHat size={24} />
          <span className="text-[10px] font-bold uppercase">Рецепты</span>
        </button>
        <button onClick={() => setActiveTab('chat')} className={cn("flex flex-col items-center gap-1 p-2 rounded-2xl transition-all", activeTab === 'chat' ? "text-emerald-500 scale-110" : "opacity-50")}>
          <MessageSquare size={24} />
          <span className="text-[10px] font-bold uppercase">Чат</span>
        </button>
        <button onClick={() => setActiveTab('favorites')} className={cn("flex flex-col items-center gap-1 p-2 rounded-2xl transition-all", activeTab === 'favorites' ? "text-emerald-500 scale-110" : "opacity-50")}>
          <Heart size={24} />
          <span className="text-[10px] font-bold uppercase">Избранное</span>
        </button>
        <button onClick={() => setActiveTab('settings')} className={cn("flex flex-col items-center gap-1 p-2 rounded-2xl transition-all", activeTab === 'settings' ? "text-emerald-500 scale-110" : "opacity-50")}>
          <Settings size={24} />
          <span className="text-[10px] font-bold uppercase">Опции</span>
        </button>
      </nav>

      {/* Loading Overlay */}
      {isLoading && (
        <div className="fixed inset-0 z-[100] bg-black/20 backdrop-blur-sm flex items-center justify-center">
          <div className="card p-8 rounded-3xl shadow-2xl flex flex-col items-center gap-4">
            <div className="w-12 h-12 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
            <p className="font-bold">Шеф-повар думает...</p>
          </div>
        </div>
      )}
    </div>
  );
}
