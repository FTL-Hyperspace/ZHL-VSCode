struct Bar;

struct Foo : Bar
{
	LIBZHL_API void OnLoop(int speed);
	int extra;
};

extern LIBZHL_API int *Global_Speed;
